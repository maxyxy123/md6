# ShopFast Cache Lab — Bài tập 5 đến 9

Project TypeScript chạy với Node.js 24+, không cần tải package npm để chạy thử. Node HTTP + SQLite tích hợp; Redis thật tùy chọn (Docker). Module service có thể chuyển vào NestJS bằng factory provider. Phạm vi bài tập, không phải hệ thống production.

## 1. Chạy
Mở folder chứa package.json bằng VS Code. Mở Terminal:

```powershell
node -v
npm test
npm run bench
$env:CACHE_MODE="memory"
npm start
```

Node phải từ 24 trở lên. Không cần npm install vì không có dependency. Chạy với Redis thật (cần Docker Desktop, đang hoạt động):
```powershell
docker compose up -d
Remove-Item Env:CACHE_MODE -ErrorAction SilentlyContinue
npm start
```
Linux/macOS dùng `CACHE_MODE=memory npm start` hoặc `unset CACHE_MODE` trước khi start Redis thật.

API chạy localhost:3000; mặc định file shopfast.sqlite. Dữ liệu A: giá 100000, tồn 300; B: 200000, tồn 50; C: 900000, tồn 80. Để reset demo, dừng server rồi xóa file shopfast.sqlite (và -wal/-shm nếu có). Không xóa DB thật.

## 2. Test API trên PowerShell (terminal thứ hai)

```powershell
$base="http://localhost:3000"
Invoke-RestMethod "$base/products/A"
Invoke-RestMethod "$base/products/B"
Invoke-RestMethod "$base/products/A" -Method Patch -ContentType application/json -Body '{"price":150000}'
Invoke-RestMethod "$base/products/A"
Invoke-RestMethod "$base/catalog?category=phone&brand=acme,nova&max=220000"
Invoke-RestMethod "$base/catalog?max=220000&brand=nova,acme&category=phone"
Invoke-RestMethod "$base/lock-demo/A"
Invoke-RestMethod "$base/categories"
Invoke-RestMethod "$base/cart" -Headers @{"x-user-id"="u1"} -Method Put -ContentType application/json -Body '{"items":[{"id":"A","qty":1}]}'
Invoke-RestMethod "$base/cart" -Headers @{"x-user-id"="u1"}
Invoke-RestMethod "$base/orders" -Method Post -ContentType application/json -Body '{"order":"order-1","product":"A","qty":1}'
Invoke-RestMethod "$base/orders/order-1/cancel" -Method Post
Invoke-RestMethod "$base/metrics"
```

Nếu dùng Redis thật: chạy `docker compose stop redis` trong terminal thứ hai rồi lặp GET product/catalog/categories/cart; cần vẫn 200. Chạy PATCH giá khi Redis dừng, GET ngay rồi `docker compose start redis`, GET lại; cần đều giá mới. Chạy `docker compose exec redis redis-cli DBSIZE` để quan sát. Đây là bước kiểm thử tích hợp đề xuất, chưa chạy trong môi trường đóng gói.

## 3. Hồ sơ
- docs/05-va-loi.md ... docs/09-tang-toc.md: báo cáo từng bài.
- src/: source code tương ứng, chính sách cache/adapter, database, HTTP.
- tests/lab.test.ts: tái hiện lỗi và test chức năng.
- tests/benchmark.ts: mô phỏng tải.
- results/: log test và benchmark đã chạy khi đóng gói.

## 4. Nộp GitHub (Windows)
1. Giải nén ZIP, vào folder shopfast-cache-lab (chứa package.json).
2. Truy cập https://github.com/new, tạo repository tên shopfast-cache-lab. Chọn Public nếu giảng viên yêu cầu truy cập; nếu Private thì cấp quyền cho giảng viên. Không khởi tạo README, .gitignore hoặc license vì project đã có sẵn file.
3. Mở Terminal trong VS Code:
```powershell
git init
git add .
git commit -m "Hoan thanh bai tap cache 5-9"
git branch -M main
git remote add origin https://github.com/TEN_GITHUB/shopfast-cache-lab.git
git push -u origin main
```
Thay TEN_GITHUB bằng username thật. Nếu Git hỏi danh tính, dùng git config user.name và git config user.email của bạn rồi chạy lại commit. Đăng nhập GitHub khi Git Credential Manager yêu cầu.
4. Refresh repo: kiểm tra có README.md, src, docs, tests, results. Sao chép URL repo và dán vào ô nộp bài trên hệ thống. Nếu mỗi bài có ô riêng, dán link thư mục docs tương ứng (hoặc cùng URL repo nếu giảng viên cho phép).
5. Không commit password, token hoặc database local. Không nộp link mẫu chưa đổi username.

Giới hạn: đã chạy mô phỏng với MemoryCache và SQLite trên Node 24. Redis thật, nhiều máy, p99 production chưa kiểm thử; kết quả mô phỏng không phải số liệu hệ thống ShopFast thật. B6 có giới hạn lease như báo cáo; B8 giả định nghẽn ghi cùng dòng; triển khai production cần auth, observability, connection pool và load test.
