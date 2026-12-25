# LexiRush — Web Ôn Từ Vựng Tiếng Anh Qua Mini-Game & SRS

Ứng dụng web giúp giải quyết tình trạng **học trước quên sau** khi học từ vựng tiếng Anh bằng cách kết hợp thuật toán **Spaced Repetition (SM-2)** với **5 trò chơi tương tác** và công cụ nhập / import từ vựng siêu nhanh.

## Tính năng chính

- **5 Mini-Game ôn từ vựng:**
  1. **Trắc Nghiệm Tốc Độ (Blitz Quiz):** Chế độ Anh→Việt, Việt→Anh, Nghe→Chọn nghĩa hoặc Trộn đa giác quan; combo nhân điểm tới x5.
  2. **Nối Cặp Thần Tốc (Memory Match):** Ghép cặp tiếng Anh – tiếng Việt theo từng đợt kèm phát âm và bảng thời gian.
  3. **Gõ Từ & Nghe Viết (Typing & Dictation):** Chủ động nhớ chính tả qua ngữ cảnh câu ví dụ, hỗ trợ gợi ý từng chữ cái và chế độ nghe viết.
  4. **Flashcard 3D SRS:** Lật thẻ chuẩn SM-2 (`Quên sạch`, `Hơi mơ hồ`, `Nhớ được`, `Quá dễ`). Từ bị đánh dấu quên sẽ quay lại ngay trong phiên để học lại.
  5. **Mưa Từ Vựng (Word Meteor):** Game arcade phòng thủ lá chắn — hỗ trợ cả **gõ phím bắn laser** (PC) lẫn **chọn nhanh** (điện thoại).
- **Chống quên tự động (SM-2 Spaced Repetition):** Tự tính lịch ôn lại cho từng từ, ưu tiên đẩy từ hay sai và từ sắp quên lên đầu hàng đợi.
- **Thêm từ linh hoạt:**
  - **Gõ tay nhanh** (`Ctrl + Enter` để lưu & nhập tiếp), có nút **Tự điền IPA & câu ví dụ** qua từ điển tiếng Anh.
  - **Import hàng loạt:** Dán trực tiếp từ Quizlet / Excel / Google Sheets / ghi chú (`word - meaning`, `word : meaning`, `word | meaning`, `Tab`) hoặc tải file `.CSV`, `.TXT`, `.JSON`.
  - **Gói từ chọn lọc:** 4 bộ từ khởi đầu (Giao tiếp, Công việc & IT, IELTS, Phrasal Verbs).
- **Phát âm & Sao lưu:** Web Speech API (giọng US / UK, chỉnh tốc độ), hiệu ứng âm thanh Web Audio, xuất CSV (mở chuẩn tiếng Việt trên Excel) và sao lưu JSON.

## Chạy cục bộ

```bash
npm install
npm run dev
```

## Build production

```bash
npm run build
```
