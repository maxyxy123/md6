# Bài 8 — Tồn kho flash sale

## A. Phân tích
Input: orderId duy nhất (idempotency key), productId, qty nguyên dương; cancel(orderId).
Output: RESERVED / OUT_OF_STOCK / CANCELLED / NOT_FOUND / CONFLICT; stock không âm; phản hồi sau commit. Khó nhất là đồng thời không oversell và trả thành công dưới 500ms khi cùng một dòng chỉ chịu 150 lượt ghi/giây, trong khi tải cần 400/giây.

## B. So sánh
Các con số dưới đây là ước tính thiết kế, không phải benchmark production.

| Tiêu chí | Write-through từng đơn (DB nguồn thật) | Redis-first + write-behind | DB transaction theo lô (chọn) |
|---|---|---|---|
| Phản hồi | Nếu quá tải, hàng đợi tăng 250 đơn/s, khó giữ 500ms | Redis thường vài ms trước sync | Chờ gom 20ms + DB commit; mục tiêu <500ms |
| 400 lượt/s | 400 update cùng dòng >150 | Redis Lua xử lý nhanh; DB batch | ~50 lần cập nhật dòng/s nếu mỗi batch 20ms, dưới 150 (ước tính) |
| Redis restart | An toàn nếu DB commit trước | Redis-only có thể mất event/stock; AOF không đủ nếu chưa fsync hoặc failover mất dữ liệu | Không ảnh hưởng tồn kho đã commit |
| Không bán vượt | Conditional update/transaction | Lua nguyên tử khi Redis khỏe, phải có durable ledger + recovery gate | Transaction khóa ghi, kiểm tra số dư cho từng đơn |
| Cài đặt / vận hành | Đơn giản nhưng điểm nghẽn dòng | Phức tạp: replay, dedupe, AOF, reconciliation | Trung bình: batching, ledger, idempotency, timeout |
| Đối soát cuối chiến dịch | DB cập nhật luôn | Phải drain, replay, đối chiếu | DB luôn đúng sau commit |

Chọn DB-first microbatch. Thay vì 400 lần cập nhật cùng dòng, gom 20ms hoặc tối đa 200 yêu cầu/transaction, cập nhật mỗi dòng sản phẩm một lần sau khi xử lý từng order. Vẫn có một INSERT ledger cho mỗi order được chấp nhận; giả định bottleneck đề bài là ghi cùng dòng, không phải tổng throughput DB. Nếu toàn DB chỉ chịu 150 writes/s thì giải pháp này không đủ.

## C. Thuật toán
1. Validate orderId và qty; đưa vào queue tối đa 2.000. Gom lô mỗi 20ms.
2. BEGIN IMMEDIATE (SQLite khóa ghi); với PostgreSQL thực tế dùng SELECT FOR UPDATE, khóa các sản phẩm theo thứ tự nhất quán hoặc conditional UPDATE cùng transaction.
3. Đọc stock, kiểm tra ledger orderId. Với đơn mới, stock >= qty mới giảm; nếu không từ chối. Không xác nhận trước commit.
4. Ghi order ledger và cập nhật mỗi product một lần, tăng version và catalog epoch; COMMIT. Rollback cả lô khi lỗi, retry cùng orderId.
5. Hủy đơn: đọc ledger trong transaction, chỉ hoàn kho nếu RESERVED; đổi trạng thái CANCELLED. Retry hủy không hoàn thêm. Reserve lại ID đã hủy bị từ chối.
6. Redis restart: Redis chỉ cache đọc; DB + ledger bền vững là nguồn thật. Sau restart đọc version từ DB và dựng lại cache. Nếu service chết trước commit, client chưa được xác nhận; retry cùng ID. Nếu chết sau commit trước phản hồi, client retry nhận trạng thái ledger cũ.
7. Đối soát: stock đầu kỳ + nhập/điều chỉnh − tổng qty đơn RESERVED = stock cuối kỳ. Điều chỉnh ngoài luồng phải có audit ledger riêng (chưa triển khai trong lab).

Benchmark thực chạy: 400 request đồng thời với stock 300 → 300 thành công, 100 bị từ chối, tồn 0, 2 lần cập nhật dòng; thời gian xem results/benchmark.txt. Test còn mở lại file SQLite, hủy lặp, reserve lặp và mua lại phần kho được hoàn.
Giới hạn: test burst local không chứng minh p99 dưới 500ms ở tải production; SQLite single writer và busy_timeout có thể vượt 500ms khi tranh chấp liên tiến trình. Cần load test DB thật, timeout/backpressure và theo dõi p99 trước triển khai. Không dùng Redis làm nguồn tồn kho.
