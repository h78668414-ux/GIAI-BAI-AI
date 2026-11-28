const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = "gemini-3.8-flash";

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.static(__dirname));

// ==============================
// GỌI GEMINI CÓ GIỚI HẠN THỜI GIAN
// ==============================
async function callGemini(request) {
    const timeout = new Promise((_, reject) => {
        setTimeout(() => {
            reject(new Error("AI phản hồi quá thời gian chờ."));
        }, 30000);
    });

    return Promise.race([
        ai.models.generateContent(request),
        timeout
    ]);
}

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
// GIẢI BÀI TẬP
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

        const parts = [{
            text: `
Bạn là GIAI-BAI-AI, trợ lý học tập cho học sinh lớp 1 đến lớp 12.

Hãy giải bài bằng tiếng Việt, chính xác và dễ hiểu.

QUY TẮC:
- Đọc kỹ đề bài và ảnh nếu có.
- Giải từng bước ngắn gọn.
- Ghi đáp án cuối cùng.
- Không dùng LaTeX.
- Trình bày phép tính dễ nhìn.
- Không tự bịa dữ liệu nếu ảnh không rõ.
- Nếu thiếu dữ kiện, hãy hỏi lại.

Đề bài:
${question || "Hãy đọc đề trong ảnh và giải giúp em."}
`
        }];

        if (image) {
            const match = image.match(
                /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/
            );

            if (!match) {
                return res.status(400).json({
                    status: "error",
                    message: "Ảnh không đúng định dạng."
                });
            }

            parts.push({
                inlineData: {
                    mimeType: match[1],
                    data: match[2]
                }
            });
        }

        const response = await callGemini({
            model: MODEL,
            contents: [{
                role: "user",
                parts
            }]
        });

        res.json({
            status: "success",
            message: response.text || "AI chưa tạo được câu trả lời.",
            question
        });

    } catch (error) {
        console.error("Lỗi giải bài:", error);

        res.status(500).json({
            status: "error",
            message: "AI đang bận hoặc phản hồi quá lâu. Hãy thử lại nhé!"
        });
    }
});

// ==============================
// CHAT TỰ NHIÊN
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

        const validHistory = history
            .filter(item =>
                (item.role === "user" || item.role === "model") &&
                typeof item.text === "string"
            )
            .slice(-6)
            .map(item => ({
                role: item.role,
                parts: [{
                    text: item.text.slice(0, 3000)
                }]
            }));

        validHistory.push({
            role: "user",
            parts: [{
                text: message.slice(0, 5000)
            }]
        });

        const response = await callGemini({
            model: MODEL,
            contents: validHistory,
            config: {
                systemInstruction: `
Bạn là AI trò chuyện của GIAI-BAI-AI.

Hãy nói chuyện tự nhiên bằng tiếng Việt.
Thân thiện, gần gũi, trả lời ngắn gọn như nhắn tin.
Có thể nói về học tập, game, bóng đá, phim,
âm nhạc, công nghệ và cuộc sống.
Không ép người dùng phải học.
Biết hỏi lại khi chưa hiểu.
Giữ ngữ cảnh dựa trên lịch sử chat.
Không lặp lại lời chào ở mỗi tin nhắn.
Không tự nhận mình là con người.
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
            message: "AI đang bận hoặc quá tải. Bạn thử lại nhé!"
        });
    }
});

// ==============================
// KHỞI ĐỘNG
// ==============================
app.listen(PORT, () => {
    console.log(
        `GIAI-BAI-AI đang chạy tại http://localhost:${PORT}`
    );
});