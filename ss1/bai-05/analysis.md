# Bài 5
| Lỗi | Input | Thực tế | Mong đợi |
|---|---|---|---|
| Chỉ gọi model một lần | Đơn 1024 của tôi đang ở đâu? | Tool chạy nhưng response đầu không có text, trả rỗng | Gửi kết quả về model, tiếp tục tới end_turn |
| Thiếu assistant trong lịch sử | Đơn 1024 của tôi đang ở đâu? (thử gửi lịch sử sang model lần hai) | Tool result không có tool_use tương ứng trong assistant; mock báo lỗi | assistant chứa tool_use rồi user chứa tool_result cùng ID |

Test đối chứng: Xin chào → Xin chào! Không cần tool. Các kết quả là từ mock, không phải API thật. Giới hạn 20 vòng là chốt an toàn, vượt giới hạn báo lỗi thay vì giả vờ hoàn tất.
