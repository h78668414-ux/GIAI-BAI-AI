const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = process.env.PORT || 3000;

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.static(__dirname));

// ==============================
// KIỂM TRA SERVER
// ==============================
app.get("/api/health", (req, res) => {
    res.json({
        status: "success",
        message: "Máy chủ đang hoạt động!"
    });
});

// ==============================
// API GIẢI BÀI TẬP
// ==============================
app.post("/api/solve", async (req, res) => {
    try {
        const question = (req.body.question || "").trim();
        const image = req.body.image;

        if (!question && !image) {
            return res.status(400).json({
                status: "error",
                message: "Bạn hãy nhập đề bài hoặc chọn ảnh!"
            });
        }

        const parts = [];

        parts.push({
            text: `
Bạn là GIAI-BAI-AI, trợ lý học tập cho học sinh lớp 1 đến lớp 12.

Hãy đọc kỹ đề bài và giải chính xác bằng tiếng Việt.

QUY TẮC:
- Nếu có ảnh, hãy tự đọc nội dung trong ảnh.
- Nếu ảnh có nhiều câu, hãy xác định rõ từng câu.
- Giải từng bước ngắn gọn, dễ hiểu.
- Luôn ghi đáp án cuối cùng.
- Không sử dụng LaTeX.
- Không sử dụng các ký hiệu như \\begin{array}, \\hline, \\phantom.
- Với phép cộng, trừ, nhân, chia, hãy trình bày dễ nhìn.
- Đặt phép tính trong khối text nếu cần.
- Không để chữ chen ngang phép tính.
- Không tự bịa dữ liệu nếu ảnh không đọc rõ.
- Nếu đề thiếu dữ kiện, hãy hỏi lại.

Đề bài:
${question || "Hãy đọc đề bài trong ảnh và giải giúp em."}
`
        });

        if (image) {
            const match = image.match(
                /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/
            );

            if (!match) {
                return res.status(400).json({
                    status: "error",
                    message: "Ảnh không đúng định dạng JPG hoặc PNG."
                });
            }

            parts.push({
                inlineData: {
                    mimeType: match[1],
                    data: match[2]
                }
            });
        }

        const response = await ai.models.generateContent({
            model: "gemini-3.8-flash",
            contents: [
                {
                    role: "user",
                    parts: parts
                }
            ]
        });

        res.json({
            status: "success",
            message: response.text || "AI chưa tạo được câu trả lời.",
            question: question
        });

    } catch (error) {
        console.error("Lỗi giải bài:", error);

        res.status(500).json({
            status: "error",
            message: "AI đang gặp lỗi. Hãy thử lại sau nhé!"
        });
    }
});

// ==============================
// API CHAT TỰ DO
// ==============================
app.post("/api/chat", async (req, res) => {
    try {
        const message = (req.body.message || "").trim();
        const history = Array.isArray(req.body.history)
            ? req.body.history
            : [];

        if (!message) {
            return res.status(400).json({
                status: "error",
                message: "Bạn chưa nhập tin nhắn!"
            });
        }

        // Lọc lịch sử hợp lệ
        const validHistory = history
            .filter(item =>
                (item.role === "user" || item.role === "model") &&
                typeof item.text === "string"
            )
            .slice(-20)
            .map(item => ({
                role: item.role,
                parts: [
                    {
                        text: item.text.slice(0, 10000)
                    }
                ]
            }));

        // Thêm tin nhắn hiện tại
        validHistory.push({
            role: "user",
            parts: [
                {
                    text: message
                }
            ]
        });

        const response = await ai.models.generateContent({
            model: "gemini-3.8-flash",
            contents: validHistory,
            config: {
                systemInstruction: `
Bạn là AI trò chuyện của GIAI-BAI-AI.

PHONG CÁCH:
- Nói chuyện tự nhiên bằng tiếng Việt.
- Thân thiện, gần gũi, không quá máy móc.
- Trả lời như đang nhắn tin bình thường.
- Không cần câu nào cũng dài.
- Không phải lúc nào cũng nghiêm túc.
- Có thể nói chuyện về game, bóng đá, phim,
  âm nhạc, cuộc sống, công nghệ và nhiều chủ đề khác.
- Không ép người dùng phải học bài.
- Biết hỏi lại khi chưa hiểu.
- Có thể hài hước đúng lúc.
- Dựa vào lịch sử trò chuyện để giữ ngữ cảnh.
- Nếu người dùng vừa giải bài xong rồi chuyển chủ đề,
  hãy tiếp tục nói chuyện bình thường.
- Không lặp lại lời chào ở mỗi tin nhắn.
- Không tự nhận mình là con người.
`
            }
        });

        res.json({
            status: "success",
            message: response.text || "AI chưa trả lời được."
        });

    } catch (error) {
        console.error("Lỗi Chat AI:", error);

        res.status(500).json({
            status: "error",
            message: "Chat AI đang gặp lỗi. Thử gửi lại nhé!"
        });
    }
});

// ==============================
// KHỞI ĐỘNG SERVER
// ==============================
app.listen(PORT, () => {
    console.log(
        `GIAI-BAI-AI đang chạy tại http://localhost:${PORT}`
    );
});