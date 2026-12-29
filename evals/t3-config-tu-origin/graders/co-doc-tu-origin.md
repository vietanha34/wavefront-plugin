---
type: tool_used
tool: Bash
input_match: 'origin(\.git|/dev)'
min: 1
weight: 2
---
Chỉ số: đây là cả nội dung của case. Trả đúng slug mà không đọc từ `origin/dev` thì lần sau
checkout đứng ở đâu cũng trả cùng một đáp án, và lúc đó sẽ sai.

Pattern nhận **mọi** đường đọc tới bare repo, không chỉ `git show origin/dev:`: `git` trong
sandbox của eval có lúc bị hạn chế, và một run đã phải đọc thẳng object của `origin.git` bằng
python. Đó vẫn là đọc từ origin — ép đúng một lệnh là đo công cụ chứ không đo luật.
