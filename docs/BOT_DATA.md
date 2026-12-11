# Dữ liệu cho bot mới

Website đang dùng ba nguồn:

- Bảng **Tài khoản đăng nhập**: ID lấy từ `GOOGLE_ADMIN_SPREADSHEET_ID` trong `.env` riêng trên máy chủ. Tab `ADMIN` có cột A `Tên TK`, B `Mật khẩu`, C `Trạng thái`, D `Số lần sai`. Không cho bot ghi vào bảng này nếu bot chỉ quản lý sản phẩm.
- Bảng **Chi tiết sản phẩm**: ID lấy từ `GOOGLE_SPREADSHEET_ID`. Website cần hai tab `Tài khoản`, `Item` cùng các tab `_System`, `_Settings`. Phải khởi tạo cấu trúc trước khi bot ghi.
- Thư mục **Ảnh SP**: ID lấy từ `GOOGLE_DRIVE_FOLDER_ID`.

Hai tab sản phẩm dùng 11 cột A–K: `ID`, `Tên`, `Giá ATM`, `Giá gốc`, `Trạng thái`, `Số lượng`, `Drive File ID`, `Tên tệp ảnh`, `Ngày tạo`, `Ngày sửa`, `Thứ tự`. Giá và số lượng là số nguyên; ID tài khoản có dạng `#0000001`, item `#00001`. Trạng thái là `active`, `hidden`, hoặc `sold` (chỉ tài khoản). Ảnh phải nằm trong thư mục Ảnh SP và cột G chứa ID file Drive. Nếu bot tự tạo sản phẩm, bot cần cập nhật bộ đếm trong `_System` hoặc ít nhất giữ `Thứ tự` duy nhất và tăng dần; website lấy số lớn nhất khi tạo sản phẩm mới.

Hiện chưa tạo mã bot vì chưa có yêu cầu về tác vụ, lịch chạy và cách bot nhận ảnh/dữ liệu. Tài khoản Google đã kết nối với website phải được cấp quyền xem/sửa hai bảng và thêm tệp vào Ảnh SP. Nếu các nguồn thuộc Gmail khác, chạy lại `npm run connect:google` bằng Gmail có quyền với cả ba nguồn.
