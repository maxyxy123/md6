# Bài 9 — Tầng tăng tốc ShopFast

## Đặc tả
Ưu tiên chi tiết sản phẩm (giá), danh mục lọc tốn truy vấn, danh sách danh mục ít đổi, giỏ hàng riêng người dùng. Đây là bốn nhóm điển hình, không mở rộng sang checkout/payment/media chưa có yêu cầu. Mục tiêu giảm truy vấn nặng, giữ giá chính xác và suy giảm có kiểm soát khi Redis lỗi. Đặt hàng dùng B8, không cache thao tác ghi quan trọng.

## Kiến trúc
```mermaid
flowchart TD
  HTTP[HTTP API] --> P[ProductService]
  HTTP --> C[CatalogService]
  HTTP --> I[InventoryService]
  P --> L[CacheLayer + policies + metrics]
  C --> L
  P --> DB[(SQLite: source of truth)]
  C --> DB
  I --> DB
  L --> R[RedisCache adapter]
  L -. fallback loader .-> DB
  DB -. version and epoch .-> P
  DB -. version and epoch .-> C
```

| Nhóm | Key vật lý | TTL | Vô hiệu hóa | Lý do |
|---|---|---:|---|---|
| Product | shopfast:product:slot:N (512) | 300s | version + DEL khi update | dữ liệu giá/tồn kho đổi thường xuyên; version bảo vệ giá |
| Category | shopfast:category:slot:N (32) | 86400s | category epoch nếu sửa taxonomy | ít thay đổi; lab taxonomy cố định |
| Cart | shopfast:cart:slot:N (256) | 120s | version theo user + DEL | dữ liệu riêng, không cache giá trong giỏ; tính giá hiện hành khi hiển thị/checkout |
| Catalog | shopfast:catalog:slot:N (256) | 60s | catalog epoch khi price/stock thay đổi | query nặng, nhóm toàn bộ filter; stock ≤60s |

Không trả giá cũ cho lượt đọc bắt đầu sau khi update đã commit, kể cả DEL thất bại, Redis restart, hoặc stale writer ở cache: phiên bản đọc từ DB authoritative. Request đang chồng lấn update có thể thấy snapshot hợp lệ trước update (linearization point là lúc đọc version); giá lúc checkout phải kiểm tra trong transaction riêng. Không hứa tính nhất quán nếu đọc DB replica trễ.
Cart API chỉ lưu id và qty; không lưu giá. Identity lấy từ header demo, production phải lấy từ auth/session đã xác minh; không tin header tùy ý. Category chưa có endpoint sửa taxonomy, khi bổ sung phải tăng epoch trong transaction.
Quota bốn nhóm tối đa 1.056 slot dữ liệu; mỗi value <=64 KiB. Redis có maxmemory 64MB và noeviction; khi lỗi ghi do hết bộ nhớ, fallback. Lock-demo là namespace riêng, không tính trong quota bốn nhóm. Với nhiều tenant cần thêm tenant vào identity.

## Metrics
GET /metrics trả hit, miss, error, bypass và hitRate (%) từng loại = hit/(hit+miss)*100; bypass không đưa vào mẫu số, errors có thể chồng miss. Redis adapter có timeout 250ms/command; lỗi get/set bị bắt và loader DB vẫn phục vụ. DB không hoạt động không thể đảm bảo fallback. Có thể bổ sung circuit breaker và client pool thực khi production.
Xem results/benchmark.txt cho số đo local. Workload 30 request giống nhau/loại, cache ban đầu rỗng, delay DB giả lập 25/80/20/15ms. 29 hit, 1 miss (96,67%) mỗi nhóm; số query loader từ 30 xuống 1. Không tính query version/epoch nhẹ vào số query loader; hệ thống vẫn đọc metadata từ DB mỗi lượt để giữ giá chính xác. Số đo không đại diện chi phí thật hoặc traffic thật. Không tuyên bố đạt SLA production.
Test B9 tắt MemoryCache, cập nhật giá, đọc product/catalog/category/cart không ném lỗi; bật lại vẫn trả giá đúng. Muốn kiểm tra Redis thật, xem README.
