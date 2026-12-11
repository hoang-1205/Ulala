# TỔNG HỢP CHỨC NĂNG WEBSITE TRUNG

**Ngày tổng hợp:** 06/12/2026  
**Trạng thái:** Phạm vi chức năng đã được chủ website xác nhận.  
**Nội dung:** Website giới thiệu và bán tài khoản Blox Fruits, item game; khách liên hệ mua qua Zalo.

Tài liệu ghi lại các quyết định cuối cùng trong quá trình trao đổi. Các lựa chọn đã được sửa lại được thay thế bằng lựa chọn mới nhất. Đây là tài liệu yêu cầu chức năng, làm cơ sở cho thiết kế giao diện, dữ liệu và lập trình.

## 1. Mục tiêu và phạm vi

- Trưng bày tài khoản Blox Fruits và item game để khách xem, tìm kiếm và liên hệ mua.
- Khách truy cập công khai, không cần đăng ký hoặc đăng nhập.
- Một admin duy nhất quản lý website, sản phẩm, giá, hình ảnh và số lượng item.
- Lưu thông tin sản phẩm trong Google Sheets; lưu ảnh trong thư mục Google Drive.
- Hiển thị giá ATM và giá thẻ. Việc trao đổi, thanh toán và bàn giao sản phẩm diễn ra qua Zalo.
- Website có hai trang danh sách riêng: **Tài khoản** và **Item**.

## 2. Đối tượng sử dụng và quyền hạn

| Chức năng | Khách truy cập | Admin |
|---|---|---|
| Xem danh sách, hình ảnh và giá sản phẩm | Có, không cần đăng nhập | Có |
| Tìm theo ID/tên, lọc khoảng giá, chuyển trang | Có | Có |
| Xem chi tiết trong khung nổi | Có | Có |
| Chọn số lượng item muốn mua | Có, với item còn hàng | Có thể xem như khách |
| Sao chép tin nhắn mua hàng, mở Zalo | Có, với sản phẩm đang được bán | Có thể xem như khách |
| Thêm, sửa, ẩn và xóa sản phẩm | Không | Có |
| Tải lên và thay hình ảnh | Không | Có |
| Quản lý giá bán, giá gốc và số lượng item | Không | Có |
| Xem tài khoản đã bán được ẩn | Không | Có |
| Quản lý thông tin Zalo chung của shop | Không | Có |

Admin đăng nhập bằng **tên đăng nhập và mật khẩu**. Website không có tài khoản user, chức năng đăng ký khách hàng hoặc chức năng tạo/xóa user. Yêu cầu quản lý user ban đầu đã được bỏ theo lựa chọn cuối cùng.

## 3. Hai loại sản phẩm

| Thuộc tính | Tài khoản Blox Fruits | Item |
|---|---|---|
| Cách quản lý | Mỗi bản ghi tương ứng một tài khoản game | Mỗi bản ghi tương ứng một loại item, có số lượng tồn |
| Dải ID | `#0000001` đến `#9999999` | `#00001` đến `#99999` |
| Số chữ số trong ID | 7 | 5 |
| Cách cấp ID | Hệ thống tự cấp tăng dần | Hệ thống tự cấp tăng dần |
| Bộ đếm | Riêng cho tài khoản | Riêng cho item |
| Tên hiển thị | Tự tạo theo mẫu `Tài Khoản Blox Fruits [ID]` | Admin tự nhập tên cụ thể |
| Số ảnh | Một ảnh cho mỗi tài khoản | Một ảnh cho mỗi loại item |
| Sau khi bán/hết hàng | Admin ẩn tài khoản đã bán | Item hết số lượng vẫn hiển thị nhãn “Hết hàng” |

Ví dụ tên tài khoản: **Tài Khoản Blox Fruits #0000001**.

ID được cấp khi tạo sản phẩm mới. Hai bộ đếm hoạt động độc lập: tạo item không làm tăng bộ đếm tài khoản và ngược lại. Các số 0 ở đầu là một phần của định dạng ID hiển thị.

## 4. Đăng và quản lý tài khoản Blox Fruits

### 4.1. Đăng hàng loạt

1. Admin chọn nhiều tệp ảnh trong một lần tải lên.
2. Mỗi ảnh chưa trùng tên với ảnh của tài khoản đã có tương ứng một tài khoản mới.
3. Hệ thống cấp ID 7 chữ số và tạo tên hiển thị theo mẫu đã chốt.
4. Admin nhập giá riêng cho từng tài khoản trước khi đăng; thông tin khuyến mãi là tùy chọn.
5. Ảnh được lưu vào Google Drive; thông tin và liên kết ảnh được lưu trong Google Sheets.
6. Tài khoản được đăng để khách xem trên trang Tài khoản.

Mỗi tài khoản chỉ có một ảnh. Việc chọn nhiều ảnh là đăng nhiều tài khoản, không phải thêm nhiều ảnh cho cùng một tài khoản.

### 4.2. Tệp ảnh trùng tên

Quy tắc cuối cùng vẫn giữ cơ chế nhận diện ảnh trùng tên trong luồng đăng tài khoản:

- Nếu tên tệp ảnh tải lên trùng với ảnh của tài khoản đã tồn tại, cập nhật ảnh cho tài khoản đó.
- Giữ nguyên ID; không tạo tài khoản mới và không cấp ID mới cho thao tác thay ảnh.
- Xóa ảnh cũ trên Google Drive sau khi thay ảnh thành công.
- Mỗi tài khoản chỉ giữ ảnh hiện tại, không lưu kho ảnh cũ để khôi phục.

**Phân biệt:** tên tệp ảnh được dùng để nhận diện trường hợp cập nhật ảnh. ID và tên tài khoản hiển thị được tạo tự động theo quy tắc mới, không lấy trực tiếp từ tên tệp ảnh.

### 4.3. Tài khoản đã bán

- Sau khi bán qua Zalo, admin ẩn tài khoản khỏi danh sách công khai.
- Thông tin và ảnh vẫn được giữ để admin xem, quản lý.
- Khách không nhìn thấy tài khoản đã được ẩn trong danh sách bán hàng.
- Ẩn tài khoản đã bán là thao tác khác với xóa vĩnh viễn.

## 5. Đăng và quản lý item

### 5.1. Thông tin item

- ID 5 chữ số do hệ thống tự cấp bằng bộ đếm riêng.
- Tên loại item do admin tự nhập.
- Một ảnh đại diện.
- Giá bán, thông tin khuyến mãi nếu có.
- Số lượng tồn kho của loại item.

Một bài đăng đại diện cho một loại item có thể có nhiều món giống nhau. Không cần tạo một bài đăng riêng cho từng món trong kho.

### 5.2. Cập nhật tồn kho

Admin được sử dụng cả hai cách:

| Cách cập nhật | Ví dụ |
|---|---|
| Nhập số lượng đã bán để hệ thống trừ kho | Đang có 10, admin ghi nhận bán 3, số lượng còn lại là 7 |
| Chỉnh trực tiếp số lượng còn lại | Admin sửa trường số lượng tồn thành 7 |

Việc ghi nhận bán hàng do admin thực hiện sau giao dịch qua Zalo. Thao tác khách xem sản phẩm, chọn số lượng, sao chép tin nhắn hoặc mở Zalo không phải xác nhận bán thành công.

### 5.3. Item hết hàng

- Khi số lượng về 0, item vẫn xuất hiện trên website.
- Hiển thị nhãn **Hết hàng**.
- Khách vẫn xem được thông tin và hình ảnh.
- Nút liên hệ mua của item đó tạm ngừng hoạt động.

## 6. Giá ATM, giá thẻ và khuyến mãi

### 6.1. Quy tắc giá

Trong tài liệu này, **giá bán** là mức giá hiện đang áp dụng cho sản phẩm; **giá gốc** là mức trước giảm được hiển thị khi có khuyến mãi.

| Mức giá | Quy tắc |
|---|---|
| Giá ATM | Bằng giá bán |
| Giá thẻ | Bằng giá bán × 1,2, tức cao hơn 20% |
| Giá gốc | Thông tin tùy chọn để hiển thị gạch ngang khi có khuyến mãi |

Ví dụ không có khuyến mãi:

| Giá bán | Giá ATM | Giá thẻ |
|---:|---:|---:|
| 100.000đ | 100.000đ | 120.000đ |
| 700.000đ | 700.000đ | 840.000đ |

### 6.2. Khuyến mãi tùy chọn

- Admin không bắt buộc nhập giá giảm cho mọi sản phẩm.
- Sản phẩm có khuyến mãi hiển thị giá gốc gạch ngang và giá bán sau giảm.
- Giá ATM và giá thẻ được xác định từ giá bán đang áp dụng.
- Không có yêu cầu đồng hồ đếm ngược Flash Sale trong phạm vi đã chốt.

Ví dụ: giá gốc 100.000đ, giá bán sau giảm 80.000đ thì giá ATM là 80.000đ và giá thẻ là 96.000đ.

### 6.3. Tổng tiền khi mua nhiều item

Khách chọn số lượng trên website. Hệ thống tính và hiển thị tổng theo từng mức giá:

- **Tổng ATM = giá bán một item × số lượng.**
- **Tổng thẻ = giá bán một item × 1,2 × số lượng.**

Ví dụ mua 3 item, giá bán mỗi item 100.000đ: tổng ATM là **300.000đ**, tổng thẻ là **360.000đ**.

## 7. Giao diện dành cho khách

### 7.1. Điều hướng và danh sách

- Thanh điều hướng có mục Tài khoản và Item, dẫn đến hai trang danh sách riêng.
- Danh sách được chia trang, có nút chuyển trang 1, 2, 3…
- Không sử dụng cuộn tự tải hoặc nút Xem thêm theo lựa chọn cuối cùng.
- Có ô tìm kiếm theo ID hoặc tên sản phẩm.
- Có bộ lọc theo khoảng giá.
- Có chế độ sáng và tối để khách tự chuyển đổi.

### 7.2. Xem chi tiết

Khách bấm vào sản phẩm để mở khung nổi ngay trên trang. Khung hiển thị:

- Ảnh lớn của sản phẩm.
- ID và tên.
- Giá ATM, giá thẻ; thông tin giá gốc/khuyến mãi nếu có.
- Nút sao chép nội dung liên hệ và nút mở Zalo.
- Với item còn hàng: phần chọn số lượng và tổng tiền tương ứng.
- Với item hết hàng: nhãn Hết hàng và nút liên hệ mua bị tạm ngừng.

Khách đóng khung để tiếp tục xem danh sách. Phạm vi đã chọn không yêu cầu trang chi tiết riêng cho từng sản phẩm.

### 7.3. Cập nhật dữ liệu hiển thị

Dữ liệu mới được lấy khi khách tải lại trang. Không tự cập nhật định kỳ 30 giây, 60 giây hoặc theo một chu kỳ nền khác.

## 8. Liên hệ mua qua Zalo

- Toàn bộ sản phẩm sử dụng **một Zalo chung của shop**.
- Website chỉ hiển thị mức giá ATM/thẻ; không xử lý thanh toán trực tiếp.
- Khách có nội dung tin nhắn mẫu để sao chép.
- Khách bấm mở Zalo, tự dán tin nhắn và gửi cho shop.
- Việc trao đổi, thanh toán và nhận tài khoản/item diễn ra qua Zalo.
- Với item, tin nhắn mẫu bao gồm số lượng khách đã chọn.

Ví dụ nội dung liên hệ tài khoản:

> Mình muốn mua Tài Khoản Blox Fruits #0000001. Giá ATM: 100.000đ; giá thẻ: 120.000đ.

Ví dụ nội dung liên hệ item:

> Mình muốn mua [Tên item], ID #00001, số lượng 3. Tổng ATM: 300.000đ; tổng thẻ: 360.000đ.

Các câu trên minh họa thông tin cần thể hiện, không phải nội dung đã được gửi hay giao dịch đã được xác nhận.

## 9. Lưu dữ liệu và chỉnh sửa

### 9.1. Google Sheets

Google Sheets lưu thông tin phục vụ các chức năng đã chốt. Các nhóm thông tin cần thể hiện gồm:

| Nhóm thông tin | Nội dung |
|---|---|
| Nhận diện | Loại sản phẩm, ID và tên hiển thị |
| Giá | Giá bán hiện tại, giá gốc/khuyến mãi nếu có |
| Hình ảnh | Tham chiếu tới ảnh tương ứng trong Google Drive |
| Đối chiếu ảnh tài khoản | Tên tệp ảnh để nhận diện trường hợp tải lên trùng tên |
| Tình trạng sản phẩm | Thông tin phục vụ việc hiển thị, ẩn và quản lý tài khoản đã bán |
| Tồn kho item | Số lượng còn lại của từng loại item |

Đây là các nhóm dữ liệu rút ra từ chức năng, chưa ấn định tên cột, số tab hoặc cách bố trí vật lý của bảng tính.

Admin có thể sửa **giá và trạng thái** trên website hoặc trực tiếp trong Google Sheets. Website cần phản ánh dữ liệu đã sửa khi khách tải lại trang.

### 9.2. Google Drive

- Ảnh được admin tải qua website rồi lưu vào thư mục Google Drive.
- Thông tin sản phẩm liên kết tới đúng ảnh đang được sử dụng.
- Khi thay ảnh tài khoản trùng tên thành công, xóa ảnh cũ.
- Khi xóa vĩnh viễn sản phẩm, xóa cả ảnh tương ứng.

### 9.3. Quy mô

Chưa xác định tổng số tài khoản và item dự kiến lưu, bao gồm dữ liệu đang bán và tài khoản đã bán được ẩn.

## 10. Phân biệt ẩn, hết hàng và xóa

| Thao tác/trạng thái | Khách nhìn thấy | Dữ liệu và ảnh | Cách xử lý |
|---|---|---|---|
| Tài khoản đang bán | Có | Được giữ | Khách xem và liên hệ mua |
| Tài khoản đã bán được admin ẩn | Không có trong danh sách công khai | Được giữ để admin quản lý | Không xóa chỉ vì đã bán |
| Item có tồn kho bằng 0 | Có, kèm nhãn Hết hàng | Được giữ | Tạm ngừng nút liên hệ mua |
| Sản phẩm bị admin xóa vĩnh viễn | Không | Xóa thông tin trong Sheets và ảnh trên Drive | Không dùng cơ chế thùng rác của website |

## 11. Các luồng sử dụng chính

### 11.1. Khách mua tài khoản

1. Mở trang Tài khoản mà không cần đăng nhập.
2. Tìm theo ID/tên, lọc khoảng giá hoặc chuyển trang.
3. Chọn tài khoản để xem ảnh lớn, tên, ID và các mức giá.
4. Sao chép nội dung liên hệ và mở Zalo chung của shop.
5. Dán, gửi tin nhắn và trao đổi để mua.
6. Sau khi bán, admin ẩn tài khoản khỏi danh sách công khai.

### 11.2. Khách mua item

1. Mở trang Item, tìm loại item cần mua.
2. Mở khung chi tiết của item còn hàng.
3. Chọn số lượng, xem tổng giá ATM và tổng giá thẻ.
4. Sao chép tin nhắn có số lượng và liên hệ qua Zalo.
5. Sau giao dịch, admin ghi nhận số lượng đã bán hoặc sửa số lượng còn lại.
6. Nếu tồn kho về 0, item tiếp tục hiển thị nhưng được gắn nhãn Hết hàng và tạm ngừng nút liên hệ mua.

### 11.3. Admin cập nhật dữ liệu

1. Đăng nhập trang quản trị bằng tên đăng nhập và mật khẩu.
2. Thêm/sửa sản phẩm, giá, hình ảnh hoặc quản lý số lượng item.
3. Các thay đổi được ghi vào dữ liệu tương ứng trong Google Sheets/Drive.
4. Riêng giá và trạng thái có thể được sửa trực tiếp trong Google Sheets theo phạm vi đã chọn.
5. Khách tải lại trang để xem dữ liệu mới.

## 12. Giới hạn phạm vi và chi tiết triển khai chưa ấn định

Các điểm sau chưa được quyết định trong quá trình chốt chức năng và không được tự xem là yêu cầu đã duyệt:

- Tên thương hiệu hiển thị, logo, tên miền và địa chỉ Zalo thực tế.
- Tên đăng nhập/mật khẩu admin thực tế.
- Vị trí cụ thể của bảng tính và thư mục ảnh trên Google Drive.
- Công nghệ lập trình, môi trường triển khai và cấu trúc thư mục mã nguồn.
- Số sản phẩm trên mỗi trang và thứ tự sắp xếp mặc định.
- Giới hạn dung lượng/định dạng ảnh khi triển khai.
- Loại thẻ cụ thể; quy tắc làm tròn nếu phép tính giá phát sinh phần lẻ.
- Mức giá dùng làm cơ sở cho bộ lọc khoảng giá khi sản phẩm có đồng thời giá ATM/thẻ.
- Quy tắc riêng cho trường hợp tệp ảnh item trùng tên; quy tắc cập nhật ảnh trùng tên đã được xác nhận cho luồng đăng tài khoản.

Website trong phạm vi đã chốt không có tài khoản khách hàng, giỏ hàng, thanh toán trực tiếp, tự bàn giao tài khoản/item hoặc tự ghi nhận thanh toán chỉ từ việc khách bấm Zalo.

## 13. Bảng kiểm đối chiếu khi triển khai

Các mục dưới đây là yêu cầu để đối chiếu khi xây dựng website, không phải kết quả kiểm thử một website đã được lập trình.

- [ ] Khách xem được hai trang sản phẩm mà không cần đăng nhập.
- [ ] Có một admin duy nhất, đăng nhập bằng tên đăng nhập và mật khẩu.
- [ ] ID tài khoản có 7 chữ số, ID item có 5 chữ số và dùng bộ đếm độc lập.
- [ ] Tên tài khoản theo mẫu đã chốt; tên item do admin nhập.
- [ ] Đăng nhiều tài khoản từ nhiều ảnh trong cùng một lượt, mỗi tài khoản một ảnh.
- [ ] Ảnh tài khoản trùng tên cập nhật bản ghi cũ, giữ ID, xóa ảnh cũ sau khi thay thành công.
- [ ] Mỗi loại item có một ảnh và số lượng tồn kho.
- [ ] Giá ATM bằng giá bán; giá thẻ bằng 120% giá bán; khuyến mãi là tùy chọn.
- [ ] Khách chọn số lượng item, xem tổng giá và sao chép tin nhắn có số lượng.
- [ ] Admin vừa có thể nhập số lượng đã bán để trừ kho, vừa có thể chỉnh số lượng còn lại.
- [ ] Tài khoản đã bán được ẩn; item hết hàng vẫn hiển thị và tạm ngừng liên hệ mua.
- [ ] Có tìm kiếm ID/tên, lọc khoảng giá, phân trang và khung chi tiết nổi.
- [ ] Có giao diện sáng/tối và một Zalo chung cho shop.
- [ ] Dữ liệu lưu trong Google Sheets, ảnh lưu trong Google Drive.
- [ ] Sửa giá/trạng thái được trên website và trực tiếp trong Sheets; khách tải lại trang để cập nhật.
- [ ] Xóa vĩnh viễn sản phẩm đồng thời xóa thông tin và ảnh tương ứng.

---

**Kết luận:** Phạm vi chức năng trên đã được xác nhận trong cuộc trao đổi. Khi triển khai, sử dụng các quyết định cuối cùng trong tài liệu này; các thông số còn để mở cần được xác định riêng thay vì tự coi là đã được chọn.
