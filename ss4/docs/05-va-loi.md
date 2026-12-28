# Bài 5 — Vá cache giá sản phẩm

## 1. Chứng minh lỗi trước khi sửa

Dữ liệu ban đầu: A giá 100.000đ, B giá 200.000đ. Mỗi ca bắt đầu với cache rỗng và dữ liệu mới. Test số 1 trong results/test.txt tái tạo logic của mã gốc, không chạy ShopFast thật.

| Lỗi | Thao tác API (tương đương gọi service trong test) | Kết quả mã cũ | Kết quả đúng |
|---|---|---|---|
| Dùng chung key "product" | GET /products/A rồi GET /products/B | Lần 2 trả A giá 100.000 | B giá 200.000 |
| Không vô hiệu hóa khi cập nhật | GET /products/A; PATCH /products/A {"price":150000}; GET /products/A | 100.000 | 150.000 |
| Không có TTL tường minh | GET /products/A; đổi giá trực tiếp DB thành 150.000; tiến đồng hồ mô phỏng 24h; GET /products/A | 100.000 với store không tự hết hạn | 150.000; cache thông thường phải hết hạn trong TTL đã định |

Cache manager thật có thể có TTL mặc định tùy phiên bản/cấu hình; lỗi thứ ba là không đặt TTL một cách tường minh, không khẳng định mọi cấu hình đều lưu vĩnh viễn.

## 2. Sửa
- src/product.service.ts: findOne lấy version của đúng ID từ DB; CacheLayer dùng identity riêng cho từng sản phẩm. Khóa vật lý shopfast:product:slot:N; identity = id, version được kiểm tra trước khi trả dữ liệu. Hai sản phẩm có thể va chạm slot nhưng không bao giờ lấy nhầm dữ liệu.
- src/cache.ts: TTL 300 giây (Redis SET EX). Sau khi update thành công mới DEL slot tương ứng.
- src/db.ts: cập nhật version trong cùng transaction với giá, đồng thời tăng catalog epoch. Nếu DEL thất bại hoặc request cũ ghi đè cache sau cập nhật, version cũ không được đọc ở request mới.
- Không dùng TTL thay cho invalidation. Trả null khi sản phẩm không tồn tại. Với NestJS, có thể đăng ký class bằng factory provider truyền CacheLayer và Repository; lab hiện dùng Node HTTP trực tiếp để chạy không cần tải package.
