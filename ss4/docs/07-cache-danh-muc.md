# Bài 7 — Cache danh mục nhiều bộ lọc

## A. I/O
| Input | Kiểu | Miền hợp lệ |
|---|---|---|
| category | string | all, phone, laptop |
| brand | string[] | acme, nova; lặp hoặc phân cách dấu phẩy |
| min, max | integer VND | 0..1 tỷ, min ≤ max |
| sort | enum | price-asc, price-desc, name |
| page | integer | 1..1000; pageSize cố định 20 |

Output JSON: {items: Product[], total: number, page: number, pageSize: 20}; Product gồm id, name, category, brand, price, stock, version. Sắp xếp phụ theo id để ổn định. Tiền dùng số nguyên VND.

## B. Thiết kế
- Chuẩn hóa bằng normalize: tên viết thường cho category/brand, bỏ trùng và sort brand; default rõ ràng; tạo object có thứ tự field cố định và JSON.stringify.
- Khóa logic là JSON chuẩn hóa; SHA-256 lấy module 256 để chọn 1 trong 256 slot shopfast:catalog:slot:N. Envelope {identity,version,value}; chỉ HIT khi identity và version khớp; collision là MISS chứ không trả sai. Tối đa 256 khóa giá trị danh mục, mỗi payload <=64 KiB (~16 MiB payload tối đa, chưa tính overhead). Không tạo index/set theo từng bộ lọc. Điểm đổi lại: hot key có thể bị đẩy ra do collision hoặc cache pollution, có thể thêm rate limit tại gateway trong production.
- TTL 60s cho danh mục, bao gồm stock; giá không được dựa vào TTL. Catalog epoch từ DB tăng cùng giao dịch cập nhật stock/price; cache epoch cũ vô hiệu hóa logic đồng loạt. Cách này bảo thủ: invalidate cả kết quả không liên quan, nhưng không bỏ sót sản phẩm vừa thay đổi giá và lọt vào bộ lọc vốn không có nó.
- Trang 4+ trả thẳng DB, không ghi cache. Không cache nếu payload quá lớn.
- Chặn tham số lạ, tham số lặp (trừ brand), giá âm/NaN, giá đảo, brand/category không hợp lệ, page ngoài phạm vi, query >512 ký tự và >8 brand đầu vào; câu SQL dùng bind params và whitelist sort.
- Redis không sẵn sàng: fallback DB. Cache không phải nguồn giá.

## Luồng đọc
Request → validate/normalize → page >3? DB → trả; nếu page <=3 → đọc catalog epoch từ DB → tính slot → Redis hit identity + epoch? trả → nếu miss thì query DB → ghi slot TTL → trả.
Luồng cập nhật: transaction DB cập nhật sản phẩm → tăng product version + catalog epoch → commit → xóa slot product (best effort) → request mới không dùng epoch cũ.

## C. Kiểm thử
tests/lab.test.ts: hai query đổi thứ tự giống nhau, B từ 200.000 xuống 120.000 xuất hiện trong filter max=150.000; stock cập nhật; bypass page4; input sai; 1.500 bộ lọc hợp lệ khác nhau tạo không quá 256 slot.
Benchmark mô phỏng cho thấy warm cache dưới 20ms; chưa đo 3.000 lượt/phút qua mạng/Redis thật, chưa xác nhận SLA sản xuất.
