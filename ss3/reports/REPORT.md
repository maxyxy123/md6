# ShopFast — Bài 5–9

## Bài 5
| Lỗi | Kiểm thử trước sửa (dự kiến từ code đề) | Sau sửa |
|---|---|---|
| Không đăng ký guard | POST /orders/flash-sale 4 lần cùng tài khoản trong 60s: cả 4 qua | 3 lần 201, lần 4 trả 429 |
| SkipThrottle vô hiệu OTP | POST /auth/send-otp 4 lần trong 300s: cả 4 qua, kể cả sau khi bật guard nếu giữ decorator | 3 lần 201, lần 4 trả 429 |
Guard toàn cục và tracker tài khoản đã xác thực (demo dùng hai token cố định); OTP chưa đăng nhập dùng IP. Production cần thêm quota theo số điện thoại chuẩn hóa, xác thực thật, proxy tin cậy và storage chia sẻ. Không gửi SMS thật.

## Bài 6
Lưu start, prev, curr theo key; nếu sang một cửa sổ thì chuyển curr sang prev, nếu bỏ qua nhiều cửa sổ thì reset. estimated = curr + prev * (1 - elapsed/60000). Chỉ tăng curr khi estimated + 1 <= 100. 100 request tại giây 59, giây 61 chỉ thêm 1 request được qua, 99 bị chặn. Đây là xấp xỉ, không bảo đảm tuyệt đối 100 trong mọi khoảng trượt; nếu cần đúng tuyệt đối dùng log như bài 8. Map demo cần dọn key hết hạn khi triển khai lâu dài.

## Bài 7
I/O: apiKey (string hoặc undefined), ip (string), report (boolean), now (number ms), seller (string), plan (enum), revoked (boolean). Output: status (number), headers (Record<string,string>), message (string).
Lưu bộ đếm theo seller ID + loại quota (minute/day/report), không chứa tên gói để giữ số đã dùng khi nâng cấp. Cửa sổ cố định theo epoch, ngày UTC. Enterprise vẫn đếm ngày để hỗ trợ đổi gói nhưng không giới hạn. Demo dùng Map đồng bộ một process; production cần Redis Lua kiểm tra và tăng tất cả quota nguyên tử, TTL, kho API key đã băm và tra cứu trạng thái mới nhất.
Luồng: nhận request → tra API key → hợp lệ? lấy seller và gói hiện tại : dùng quota Free theo IP → thêm quota report nếu cần → kiểm tra tất cả → nếu vượt trả 429 + Retry-After → nếu không vượt tăng tất cả → key không hợp lệ trả 401, hợp lệ trả 200 → headers hạn mức và còn lại. Không cho key thu hồi truy cập dữ liệu.

## Bài 8
Input: request thanh toán và thời gian Redis; output: cho gửi hoặc từ chối 429/503. Giới hạn toàn hệ thống, không chia theo worker. So sánh bộ nhớ giả định 100.000 khóa hoạt động, chưa gồm overhead Redis:
| Thuật toán | Chính xác biên | Bộ nhớ ước tính | Burst | Phân tán |
|---|---|---|---|---|
| Fixed window | Có thể gấp đôi tại biên | 100k × 16 B = 1.6 MB | Cao | INCR nguyên tử |
| Sliding counter | Xấp xỉ | 100k × 24 B = 2.4 MB | Có | Lua |
| Sliding log | Chính xác | 100k × 3000 × 32 B = 9.6 GB tối thiểu theo giả định | Tối đa quota trượt | ZSET + Lua |
| Token bucket | Không bảo đảm rolling cap nếu có burst | 100k × 16 B = 1.6 MB | Có | Lua |
Chọn sliding log vì chỉ có MỘT quota ngân hàng chung: 3000 × 32 B = 96 KB dữ liệu giả định; overhead thực tế cao hơn, đo bằng MEMORY USAGE. Redis TIME + Lua xóa timestamp hết hạn, đếm, thêm ID duy nhất. Sáu process dùng cùng key. Lưu lượng đỉnh 5000/s × 30s = 150000, tối đa khoảng 90000 được cấp phép, dư khoảng 60000. Không thể nhận tất cả ngay; nếu xếp hàng cần giới hạn queue, idempotency và timeout; demo từ chối phần dư. Redis lỗi thì fail closed. Để bảo đảm giới hạn tại ngân hàng thực sự, cần dispatcher tập trung sát điểm gửi, tránh delay/reorder giữa cấp phép và gửi; Redis failover mất dữ liệu cũng cần fail closed và chờ ít nhất một cửa sổ. Code cung cấp bộ cấp phép, không kết nối ngân hàng thật.

## Bài 9
Luồng: request → xác thực đơn hàng → quota IP → quota tài khoản đặt đơn → quota OTP → handler. Ba quota kiểm tra đồng thời, không tăng quota nếu bị từ chối.
| Lớp | Hành vi | Ngưỡng mặc định | Phản hồi |
|---|---|---|---|
| IP | Flood | 120/phút | 429 |
| Account | Gom đơn flash sale | 3/phút | 429 |
| OTP | Spam SMS | 3/5 phút | 429 |
PolicyStore tách chính sách, Shield thực thi, Store lưu bộ đếm. Update policy trực tiếp không restart, kiểm tra số nguyên dương. Log request ID, IP, account, action, timestamp, lý do, status và policy. Tỷ lệ chặn nhầm = số request hợp lệ đã xác minh bị chặn / tổng request hợp lệ đã xác minh. Demo 0/1 không chứng minh production không có false positive; IP NAT và người dùng thật có thể vượt quota. Cần review, khiếu nại, giám sát, bảo vệ log và cấu hình admin có xác thực; production dùng kho phân tán. Demo dùng dữ liệu giả lập, không phải hệ thống chống bot hoàn chỉnh cho production.
