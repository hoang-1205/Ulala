# Hoàng Shop

**Chế độ mặc định:** `npm start` chạy cửa hàng và đầy đủ trang quản trị tại `/admin/`. Tài khoản đăng nhập lấy trực tiếp từ bảng riêng tư **Tài khoản đăng nhập → ADMIN**. Cấp quyền OAuth cho Gmail có quyền đọc Tài khoản đăng nhập, sửa Chi tiết sản phẩm và tải ảnh vào Ảnh SP. Máy chủ lưu refresh token trong `.runtime/google.json` và thư viện Google tự làm mới access token khi cần; không phải kết nối lại mỗi lần đăng nhập admin hay khởi động máy chủ.

Tệp tải về có dạng `client_secret_...apps.googleusercontent.com.json` với mục `web` là OAuth Client, không phải khóa Service Account. Phiên bản này dùng OAuth với My Drive theo lựa chọn của chủ shop.

Website Node.js gồm ba phần theo yêu cầu:

- `index.html`: trang chủ đặt ngay ở thư mục gốc `WEB`; giao diện tĩnh còn lại trong `src/Frontend/`. Cửa hàng công khai tại `/san-pham`, `/dich-vu`; liên kết cũ `/tai-khoan`, `/item` vẫn mở được.
- `src/Backend/`: giao diện quản trị tại `/admin`.
- `src/API/`: đăng nhập, nghiệp vụ, Google Sheets và Google Drive.
- `src/shared/`: CSS và tiện ích giao diện dùng chung.

Tên danh mục trên giao diện là **Sản phẩm** và **Dịch vụ**. Mã loại `account`/`item` trong API và tên tab `Tài khoản`/`Item` trong Google Sheets được giữ nguyên để không làm mất dữ liệu đã lưu. Tên riêng của từng bản ghi trong Sheets cũng không bị sửa khi đổi tên danh mục.

Không có sản phẩm mẫu, giỏ hàng, tài khoản khách, thanh toán hoặc bàn giao tự động. Thư mục `tests/` chỉ chứa dữ liệu kiểm thử trong bộ nhớ/thư mục tạm, không ghi vào Sheets/Drive.

## Tình trạng

Mã nguồn có quản trị tài khoản/item, tải ảnh hàng loạt, sửa giá/trạng thái, ghi nhận bán và chỉnh tồn kho, xóa sản phẩm/ảnh, cài đặt shop. Bộ kiểm thử cục bộ dùng môi trường tách biệt, không tạo sản phẩm thử trên Google.

Kết nối thực tế với Google chỉ hoàn tất sau khi chủ shop cấp quyền và trang **Dữ liệu Google** báo kết nối thành công. Khi kiểm thử OAuth bằng phản hồi giả lập, kết quả đó không chứng minh đọc/ghi Google thật đã thành công. Chưa triển khai lên hosting hoặc kiểm thử tải.

## Chạy trên Windows

Yêu cầu Node.js 22.13+; dùng một tiến trình Node.js duy nhất cho bản Sheets này.

```powershell
cd "C:\Users\nguye\OneDrive\Desktop\QuanLyTaiKhoan\WEB"
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm start
```

Chạy trong thư mục chứa `package.json`. Không chạy `Copy-Item` nếu đã có `.env` chứa cấu hình của bạn. Mở `http://localhost:3000` và `http://localhost:3000/admin`.

Tab `ADMIN` trong Tài khoản đăng nhập có hàng tiêu đề **A1: Tên TK**, **B1: Mật khẩu**, tài khoản bắt đầu từ hàng 2. Máy chủ đọc bảng qua Google API riêng tư ở mỗi lần đăng nhập, so sánh mật khẩu và tạo cookie HttpOnly. Đặt cột mật khẩu ở định dạng **Văn bản thuần túy** để giữ số 0 đầu; mật khẩu phân biệt hoa/thường và khoảng trắng. Không dùng tab USER, không trả các hàng tài khoản cho trình duyệt và không công khai Tài khoản đăng nhập. Đổi mật khẩu trong Tài khoản đăng nhập có hiệu lực ở lần đăng nhập tiếp theo; khởi động lại máy chủ nếu cần hủy ngay mọi phiên cũ.

Tệp tài khoản cục bộ cũ đã được xóa; đăng nhập chỉ dùng Tài khoản đăng nhập.

Nếu chưa có `.runtime/google.json` hoặc quyền Google đã hết hạn, cần cấp quyền trước khi website đọc được Tài khoản đăng nhập. Dừng `npm start` bằng Ctrl+C rồi chạy:

```powershell
npm run connect:google
```

Mở liên kết Google được in trong terminal, chọn Gmail có quyền với ba nguồn dữ liệu và cấp cả quyền Sheets/Drive. Giữ terminal mở cho đến khi trình duyệt báo **Đã lưu quyền Google thành công**, sau đó chạy `npm start`. Lệnh này mở máy chủ kết nối tạm trên đúng cổng callback localhost, chỉ nhận callback có mã state hợp lệ và tự thoát khi lưu quyền xong. Không cần đăng nhập tài khoản admin cục bộ. Nếu cổng đang bận, lệnh báo cần dừng máy chủ cũ, không tự dừng tiến trình khác.

## Kết nối Google bằng Gmail cá nhân

1. Mở [Google Cloud Console](https://console.cloud.google.com/), tạo project **Hoàng Shop** (Project ID do Google tạo, không cần sửa mã nguồn theo ID này) và chọn đúng project đó.
2. Trong **APIs & Services → Library**, bật **Google Sheets API** và **Google Drive API**.
3. Trong **Google Auth Platform**, cấu hình Branding và Audience. Nếu ở chế độ Testing, thêm chính địa chỉ Gmail có quyền sửa Chi tiết sản phẩm và tải ảnh vào Ảnh SP vào danh sách Test users.
4. Trong Data Access, thêm các scope `https://www.googleapis.com/auth/spreadsheets` và `https://www.googleapis.com/auth/drive`. Quyền Drive rộng là cần thiết cho cách cấu hình ID thư mục hiện có trong bản này. Chỉ cấp quyền nếu bạn đồng ý. Bản mã nguồn chỉ dùng thư mục/bảng tính đã cấu hình; không chia sẻ ảnh công khai trên Drive.
5. Tạo **Client → Web application**. Đặt Authorized redirect URI chính xác: `http://localhost:3000/api/google/callback`.
6. Nhập Client ID và Client Secret trực tiếp vào `.env` trên máy của bạn. Không gửi lên chat, không đưa vào mã giao diện, không commit:

   Khi chuyển từ project Google cũ sang **Hoàng Shop**, tạo OAuth Client mới trong project Hoàng Shop rồi thay cả hai giá trị trong `.env`. Quyền đã lưu trong `.runtime/google.json` thuộc Client cũ; sau khi thay Client, chạy lại `npm run connect:google` để cấp quyền mới. Project ID không thay thế cho Client ID.

```dotenv
HOST=127.0.0.1
PORT=3000
PUBLIC_URL=http://localhost:3000
GOOGLE_CLIENT_ID=nhap_client_id_cua_ban
GOOGLE_CLIENT_SECRET=nhap_client_secret_cua_ban
GOOGLE_SPREADSHEET_ID=ID_bang_san_pham
GOOGLE_DRIVE_FOLDER_ID=ID_thu_muc_anh
GOOGLE_ADMIN_SPREADSHEET_ID=ID_bang_dang_nhap
GOOGLE_ADMIN_SHEET=ADMIN
```

7. Cấp quyền lần đầu bằng `npm run connect:google` như trên, rồi chạy `npm start`. Đăng nhập `/admin/` bằng tài khoản trong Tài khoản đăng nhập → ADMIN. Khi đã đăng nhập, có thể chọn **Dữ liệu Google → Cấp quyền Google** để đổi tài khoản Google. Thông tin Client đã cấu hình không có nghĩa là đã lưu phiên truy cập; cần callback báo thành công.
8. Trong trang quản trị, bấm **Kiểm tra lại**, rồi **Khởi tạo cấu trúc Sheets**. Thao tác này tạo `_System`, `_Settings`, và bổ sung tiêu đề vào tab `Tài khoản`, `Item` đang trống của Chi tiết sản phẩm. Nếu có dữ liệu theo cấu trúc khác, hệ thống dừng để tránh ghi đè. Không sửa Tài khoản đăng nhập.
9. Đăng sản phẩm thật của bạn. Mỗi thao tác sẽ đọc/ghi dữ liệu thật; không cần dữ liệu mẫu.

Với ứng dụng External ở trạng thái **Testing**, refresh token cho quyền Sheets/Drive hết hạn sau 7 ngày. Trước khi vận hành lâu dài, chuyển ứng dụng sang **In production** trong Google Auth Platform → Audience và thực hiện yêu cầu xác minh nếu Google yêu cầu. Quyền vẫn có thể bị thu hồi hoặc hết hạn vì lý do khác; khi đó trang quản trị yêu cầu cấp lại. Xem [vòng đời refresh token của Google](https://developers.google.com/identity/protocols/oauth2#expiration). Không cam kết một lần cấp quyền có hiệu lực vĩnh viễn.

## Cấu trúc Sheets

Hai tab sản phẩm dùng 11 cột:

| Cột | Nội dung |
|---|---|
| A | ID dạng chuỗi có dấu # và số 0 đầu |
| B | Tên hiển thị |
| C | Giá ATM, số nguyên VNĐ |
| D | Giá gốc, để trống nếu không giảm giá |
| E | `active`, `hidden`, hoặc `sold` (chỉ tài khoản) |
| F | Số lượng item; tài khoản mặc định 1 |
| G | Drive File ID ảnh |
| H | Tên tệp gốc để đối chiếu |
| I | Thời điểm tạo |
| J | Thời điểm sửa |
| K | Thứ tự ID dạng số |

Admin chỉ sửa trực tiếp **giá C/D và trạng thái E** theo phạm vi đã chốt. Không đổi ID, tên tab, tiêu đề, bộ đếm hoặc liên kết ảnh. Không sắp xếp/chèn/xóa dòng hoặc sửa bảng tính đồng thời với thao tác ghi trên website. Sheets không có giao dịch đồng thời giữa Google UI và API; website chỉ tuần tự hóa các thao tác trong một tiến trình Node.js. Trường revision phát hiện dữ liệu thay đổi trước khi sửa nhưng không thay thế khóa giao dịch của cơ sở dữ liệu.

`_System` giữ hai bộ đếm không tái sử dụng ID đã xóa. `_Settings` giữ tên shop, điện thoại và đường dẫn Zalo. Không xóa các tab này.

## Quy tắc sử dụng

- 24 sản phẩm/trang; mới nhất trước; lọc theo giá ATM.
- Giá thẻ = làm tròn giá ATM × 1,2 đến một đồng. Tổng thẻ = đơn giá thẻ đã làm tròn × số lượng.
- Giá gốc là tùy chọn, phải lớn hơn giá bán. Giá 0 được cho phép; số lượng item là số nguyên không âm.
- Tài khoản có ID 7 chữ số; item có ID 5 chữ số. Hệ thống từ chối khi cạn dải ID.
- Đăng nhiều tài khoản: chọn tối đa 100 ảnh. Ảnh được gửi **từng ảnh một** để không giữ 1 GB ảnh trên máy chủ. Có kết quả riêng từng ảnh, nút dừng và thử lại các ảnh thất bại. Không đóng trang khi đang đăng.
- Ảnh tài khoản trùng tên (phân biệt hoa/thường, chuẩn hóa Unicode) thay ảnh hiện có, giữ ID/giá/trạng thái. Muốn sửa giá, dùng Chỉnh sửa.
- Ảnh item trùng tên báo lỗi, không tự gộp. Đổi ảnh qua Chỉnh sửa đúng item.
- Chỉ JPG, PNG, WebP tối đa 10 MB và 40 triệu pixel; từ chối ảnh động. Máy chủ kiểm tra giải mã, xoay theo EXIF, chuyển sang WebP để loại metadata và lưu Drive. Tên tệp gốc được giữ trong Sheets.
- Xóa hoặc thay ảnh: lưu tham chiếu mới trước, xóa ảnh cũ sau. Nếu Google lỗi, có hàng đợi bền vững trong `.runtime/cleanup.json`; dùng **Ảnh chờ xử lý** để thử lại. Hàng đợi kiểm tra ảnh còn được sản phẩm tham chiếu trước khi xóa. Một tiến trình bị dừng đúng sau khi Drive tạo tệp nhưng trước khi ghi journal có thể để lại tệp mồ côi; cần kiểm tra Drive khi có sự cố đó.
- Nếu yêu cầu ghi bị timeout, tải lại danh sách trước khi thử lại: Google có thể đã ghi thành công. Không bật tự động retry ghi không rõ kết quả.
- Khách tải lại trang để lấy dữ liệu mới; không polling nền. Danh sách luôn đọc Sheets mới. Các yêu cầu ảnh có thể dùng snapshot quyền hiển thị tối đa 3 giây để giảm số lượt đọc Sheets, và snapshot bị hủy sau thay đổi từ website.
- Sheets requests được xếp hàng cách nhau ít nhất 1,1 giây để hạn chế vượt quota. Đăng 100 ảnh có thể mất nhiều phút. Dữ liệu được đọc/lọc trong bộ nhớ: bản này phù hợp quy mô nhỏ, **không hỗ trợ 10 triệu sản phẩm**.
- Bấm Zalo hoặc sao chép không làm thay đổi tồn kho. Admin tự ghi nhận bán hoặc sửa số lượng sau giao dịch.

## API chính

| Phương thức | Đường dẫn | Chức năng |
|---|---|---|
| GET | `/api/products?kind=account&page=1&q=&min=&max=` | Danh sách công khai |
| GET | `/api/products/:id/image` | Ảnh sản phẩm công khai |
| GET | `/api/settings` | Thông tin shop |
| POST | `/api/auth/login` | Đăng nhập |
| GET | `/api/admin/session` | Phiên đăng nhập và CSRF |
| POST | `/api/admin/logout` | Đăng xuất |
| GET/POST | `/api/admin/google`, `/api/admin/google/connect` | Kiểm tra / bắt đầu OAuth |
| POST | `/api/admin/google/initialize` | Chuẩn bị bảng tính |
| GET/POST | `/api/admin/products` | Danh sách / thêm hoặc thay ảnh tài khoản trùng tên |
| PATCH/DELETE | `/api/admin/products/:id` | Sửa / xóa vĩnh viễn |
| POST | `/api/admin/products/:id/sale` | Ghi nhận số lượng item đã bán |
| PUT | `/api/admin/settings` | Cập nhật shop |
| GET/POST | `/api/admin/cleanup` | Xem / xử lý ảnh chờ xóa |

ID trong URL phải được URL-encode (`#` thành `%23`). Ghi admin cần cookie HttpOnly, header `X-CSRF-Token` và Origin khớp `PUBLIC_URL`. PATCH/DELETE/sale cần revision hiện tại từ danh sách admin. Ảnh dùng multipart field `image`. Lỗi trả JSON `{error, code?}`; không trả token hoặc chi tiết Google credential.

## Kiểm tra và triển khai

```powershell
npm test
npm run check
npm audit
```

Kiểm thử bao gồm quy tắc ID/giá/tồn kho, dữ liệu Sheets sai, tuần tự ghi, trang tĩnh, chặn file riêng tư, đăng nhập/CSRF/đăng xuất. Các kiểm thử không thực hiện ghi/xóa Google thật.

Khi đưa lên máy chủ: dùng Node.js một tiến trình, ổ đĩa bền vững cho `.runtime`, HTTPS qua reverse proxy, `NODE_ENV=production`, `PUBLIC_URL=https://ten-mien-cua-ban`, `HOST=0.0.0.0` nếu cần và `TRUST_PROXY` đúng số proxy tin cậy. Thêm redirect URI HTTPS vào OAuth Client. Chỉ mở thư mục Frontend/Backend/shared qua ứng dụng; không public thư mục gốc dự án. Bảo vệ và sao lưu `.env`, `.runtime` cùng cấu hình Google; cả hai bị loại khỏi Git. Phiên admin nằm trong bộ nhớ, hết hạn 8 giờ và mất khi khởi động lại.

Chưa có hosting/tên miền được chỉ định. Phải kiểm thử Google thực tế và tải dự kiến trước khi công bố website. Khi dữ liệu tăng lớn, chuyển nguồn dữ liệu chính sang cơ sở dữ liệu có chỉ mục thay vì quét toàn bộ Sheets.

### Khóa tài khoản quản trị

Tab ADMIN trong Tài khoản đăng nhập dùng cột A `Tên TK`, B `Mật khẩu`, C `Trạng thái`, D `Số lần sai`. Website tự bổ sung tiêu đề C/D khi các cột còn trống. Sau 5 lần nhập sai liên tiếp, tài khoản được ghi `Đã khóa` và không thể đăng nhập kể cả bằng mật khẩu đúng. Không tự mở khóa theo thời gian hoặc khi khởi động lại máy chủ. Để mở lại, sửa cột C của đúng tài khoản thành `Hoạt động` trong Tài khoản đăng nhập; bộ đếm bắt đầu lại ở lần đăng nhập tiếp theo. Đăng nhập đúng đặt bộ đếm về 0. Lỗi kết nối Google không tăng bộ đếm. Google cần quyền chỉnh sửa Tài khoản đăng nhập. Chạy một tiến trình máy chủ để các lần đăng nhập được xử lý tuần tự.

## Sắp xếp dự án và đánh lại ID

`docs/` chứa bản tổng hợp yêu cầu. `scripts/` chứa lệnh vận hành; `tests/` chứa kiểm thử. Chỉ giữ máy chủ quản trị OAuth đang dùng. Mã chế độ công khai cũ không còn dùng đã được xóa.

Dừng website rồi chạy `npm run reset:ids` để đánh lại ID từ 1 riêng cho tài khoản và item, theo ID cũ tăng dần. Lệnh sao lưu dữ liệu và bảng đối chiếu ID tại `.runtime/backups/`, cập nhật cả bộ đếm, giữ giá/ảnh/trạng thái/tồn kho. Mã ID cũ có thể trỏ sang sản phẩm khác sau khi đánh lại, vì vậy khách cần tải lại trang. Sau khi hoàn tất chạy `npm start`. Không sửa Google Sheets bằng công cụ khác khi đang đánh lại ID.

Tệp OAuth Client JSON gốc được cất trong `.secrets/`; máy chủ sử dụng cấu hình trong `.env`. Không đưa `.secrets/`, `.env` hoặc `.runtime/` lên GitHub.

## Đưa mã nguồn lên GitHub

`.gitignore` loại `.env`, các tệp `.env.*` (trừ `.env.example`), `.runtime/`, `.secrets/`, tệp OAuth Client JSON và các khóa riêng. `.env.example` chỉ chứa tên biến rỗng; hãy điền giá trị thật vào `.env` trên máy chạy web hoặc đặt biến môi trường riêng trong dịch vụ hosting. ID của hai bảng và thư mục Drive cũng được lấy từ biến môi trường, không nằm trong mã nguồn công khai.

Trước khi tải lên, chạy `npm test` và `npm run check`, rồi xem danh sách tệp sẽ đưa lên bằng `git status --short` hoặc `git diff --cached --name-only` sau khi thêm vào Git. Nếu một khóa từng được đưa vào Git trước đây, xóa file hiện tại không xóa khóa khỏi lịch sử Git; cần thu hồi khóa cũ trong Google Cloud và tạo khóa mới.

GitHub lưu mã nguồn; website này vẫn cần máy chủ Node.js chạy `src/API/server.js` để đăng nhập, đọc Sheets và tải ảnh lên Drive. GitHub Pages chỉ phục vụ file tĩnh nên không chạy được API quản trị.

## Cây thư mục

```text
WEB/
  index.html   # Trang chủ
  src/
    Frontend/    # Giao diện cửa hàng
    Backend/     # Giao diện quản trị
    API/         # Máy chủ và Google
    shared/      # Giao diện dùng chung
    assets/      # Logo và ảnh tĩnh
  docs/          # Tài liệu yêu cầu
  scripts/       # Lệnh kiểm tra và vận hành
  tests/         # Kiểm thử
  .runtime/      # Phiên Google, hàng đợi, sao lưu dữ liệu
  .secrets/      # OAuth Client gốc
  node_modules/  # Thư viện cài bằng npm
```

Lệnh chạy vẫn là `npm start` tại thư mục WEB. Không xóa `.runtime/google.json`, `.env` hoặc `node_modules` khi đang vận hành.

Sơ đồ dữ liệu cho bot mới: [docs/BOT_DATA.md](docs/BOT_DATA.md).
