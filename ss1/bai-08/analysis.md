# Bài 8
## I/O
Input: nội dung ticket, mã đơn nếu có. Output: danh sách đội KHO, THANH_TOAN, GIAO_HANG, CSKH; trạng thái đơn nếu tra cứu; cờ review khi đa vấn đề hoặc không chắc chắn.
## So sánh
Giả định 30 ngày/tháng = 90.000 ticket; 27.000 cần tra cứu. Đơn giá giả định 20đ/lần model, 5đ/lần tra cứu; hạ tầng 500.000đ/tháng. Không phải báo giá nhà cung cấp hay benchmark.
| Kiến trúc | Chi phí/tháng | Độ trễ trung bình giả định | Độ chính xác giả định | Bảo trì |
|---|---:|---:|---:|---|
| Model đơn, không tool | 90.000×20 + 500.000 = 2.300.000đ | 1s | 75% | Thấp |
| Agent đầy đủ, giả định 2 call/ticket | 180.000×20 + 27.000×5 + 500.000 = 4.235.000đ | 3s | 95% | Cao |
| Lai: phân loại, thêm 1 call khi cần | 117.000×20 + 27.000×5 + 500.000 = 2.975.000đ | 1,6s | 92% | Trung bình |
Chọn lai vì dưới 4 triệu theo giả định và có dư địa độ trễ. Sai 8% tương ứng 7.200 ticket × 6 phút = 720 giờ/tháng; chưa tính tiền nhân sự vì thiếu đơn giá. Nếu ngân sách bao gồm nhân sự cần đánh giá lại. Cần đo p95/p99, token thực tế và tập ticket gán nhãn; timeout 5 giây chuyển hàng đợi thủ công trong production.
## Luồng
Đọc toàn bộ nội dung, phát hiện tất cả nhóm vấn đề, tìm mã đơn và tra cứu khi có, trả nhiều đội và đánh dấu review. Prototype dùng regex thay cho model phân loại; không chứng minh được SLA hoặc độ chính xác production. Ticket dài không bị cắt mất phần cuối.
