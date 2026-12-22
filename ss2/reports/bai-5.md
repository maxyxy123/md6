# Bài 5

| Lỗi | Kịch bản | Kết quả mã cũ (dự kiến) | Kết quả đúng |
|---|---|---|---|
| Broadcast toàn namespace | 2 tab c1 theo dõi A, c2 theo dõi B; cập nhật A | Cả hai nhận A | Chỉ c1 nhận A |
| Map không dọn | 2 tab theo dõi A/B; đóng tab B, cập nhật B, mở lại B | Map giữ socket ID cũ, tăng từ 2 lên 3 | Map giảm còn 1 rồi tăng lên 2 |

Room theo orderId, kiểm tra chủ sở hữu, rời room cũ và xóa Map khi disconnect. Map rò rỉ ở server; chưa đủ bằng chứng để quy kết trình duyệt chậm.
