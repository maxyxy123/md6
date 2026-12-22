# Bài 8

Input: thay đổi số đơn, doanh thu, tồn kho. Output: snapshot và cảnh báo một chiều tới 40 người.

| Tiêu chí | Polling 5s | SSE | WebSocket |
|---|---|---|---|
| Độ trễ | 0–5s + mạng | Gần tức thời | Gần tức thời |
| Tài nguyên | 8 request/s, 691200/ngày | 40 stream, heartbeat 2/s tổng | 40 socket + heartbeat |
| Rớt mạng | Lần poll kế | EventSource tự nối lại | Socket.IO reconnect |
| Vận hành | Đơn giản | Trung bình | Phức tạp hơn |

Chọn SSE vì chỉ cần server → client. Heartbeat 20s giúp tránh idle timeout 60s; nếu LB áp hard limit 60s thì vẫn phải reconnect hoặc chỉnh LB. BehaviorSubject gửi snapshot ngay khi nối lại, kể cả ban đêm. Không bảo đảm lưu mọi cảnh báo thoáng qua trong lúc offline; cần event log/replay nếu yêu cầu đó bắt buộc. Không thể bảo đảm 10s khi mạng mất lâu hơn 10s.
