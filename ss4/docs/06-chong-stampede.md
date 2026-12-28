# Bài 6 — Chống cache stampede

## 5 phần đã điền (src/lock.ts + src/cache.ts)
1. SET lock token NX PX 2000: chỉ chủ sở hữu token duy nhất được quyền dựng giá trị, tự hết hạn 2 giây.
2. Không lấy được lock: chờ 25–34ms, đọc lại cache, thử lấy lock nếu cần. Tối đa 100 vòng; hết giới hạn trả BusyError (HTTP 503, client có thể thử lại). Chủ lock kiểm tra cache lần nữa để tránh truy vấn thừa.
3. TTL 300 + random [0,60] giây để các key không hết hạn đồng loạt.
4. Giải phóng lock bằng Lua so token rồi DEL nguyên tử, không xóa lock của chủ mới. Publish cũng kiểm tra token trong Lua để không ghi kết quả từ lease hết hạn.
5. try/finally đảm bảo trả lock khi repository ném lỗi. Nếu Redis ngừng hoạt động khi release thì TTL thu hồi lock.

Luồng: cache hit → trả; miss → lấy lock → kiểm tra lại → DB → publish có điều kiện → finally release. Nếu không được lock → đợi/đọc lại có giới hạn.

## Kết quả
Xem results/benchmark.txt. 200 request đồng thời trên cùng key rỗng (mô phỏng vừa hết TTL): trước sửa 200 truy vấn, sau sửa 1 truy vấn. DB giả lập mỗi truy vấn chờ 40ms. Wall time trước/sau không phải latency DB sản xuất: mô phỏng trước không có nghẽn, sau có polling.
Test kiểm tra DB lỗi, giới hạn vòng chờ, token cũ không thể xóa lock mới hoặc ghi cache.

## Giới hạn
Redis lease đơn lẻ không bảo đảm tuyệt đối chỉ 1 DB query nếu DB chạy lâu hơn lease, Redis mất trạng thái, hoặc tiến trình bị pause. Khi triển khai thực cần đặt deadline/cancel thực sự ở DB ngắn hơn lease và/hoặc thêm cơ chế advisory lock/fencing tại nguồn dữ liệu. Demo bảo đảm 1 rebuild dưới điều kiện lease còn hiệu lực, không giả mạo bảo đảm trong mọi lỗi mạng. Endpoint /lock-demo tách riêng; khi Redis lỗi kết nối sẽ fallback đọc DB qua ProductService, có thể tăng số query — ưu tiên khả dụng như B9. Cache demo theo ID + version, không dùng để kiểm tra quota cache trang danh mục.
