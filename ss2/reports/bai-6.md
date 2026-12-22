# Bài 6

Reconnection bật, 10 lần thử mỗi đợt, delay 1s tăng dần tối đa 15s, jitter 0.5. Connect đăng ký lại room. Disconnect hiển thị log. Server pingInterval 15s, pingTimeout 10s. Socket.IO dùng backoff và jitter để giảm nguy cơ đồng loạt reconnect; không bảo đảm chống mọi bão request. Sau khi hết 10 lần cần khởi động lại kết nối.

## Log kỳ vọng (chưa chạy thực tế)

- Đã kết nối
- Đăng ký lại room {ok:true}
- Mất kết nối: transport close hoặc ping timeout
- Thử kết nối 1
- Đã kết nối
- Đăng ký lại room {ok:true}

Thử bằng DevTools Network Offline, chờ mất kết nối, chuyển Online và gửi đơn mới.
