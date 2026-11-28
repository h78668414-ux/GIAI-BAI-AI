const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = process.env.PORT || 3000;

const MODELS = [
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite"
];

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.static(__dirname));

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function callWithTimeout(request, model) {
    let timer;

    try {
        return await Promise.race([
            ai.models.generateContent({
                ...request,
                model
            }),
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    reject(new Error("AI phản hồi quá thời gian chờ."));
                }, 20000);
            })
        ]);
    } finally {
        clearTimeout(timer);
    }
}

async function callGemini(request) {
    let lastError;

    for (let i = 0; i < MODELS.length; i++) {
        const model = MODELS[i];
        const attempts = i === 0 ? 2 : 1;

        for (let attempt = 1; attempt <= attempts; attempt++) {
            try {
                console.log(`Đang gọi model: ${model}`);

                const response = await callWithTimeout(
                    request,
                    model
                );

                console.log(`Model ${model} phản hồi thành công!`);
                return response;

            } catch (error) {
                lastError = error;

                const errorText = JSON.stringify({
                    message: error.message,
                    status: error.status,
                    code: error.code
                }).toLowerCase();

                const temporaryError =
                    error.status === 503 ||
                    error.status === 429 ||
                    error.status === 500 ||
                    error.status === 502 ||
                    error.status === 504 ||
                    error.code === 503 ||
                    error.code === 429 ||
                    error.message?.includes("quá thời gian") ||
                    errorText.includes("unavailable") ||
                    errorText.includes("high demand") ||
                    errorText.includes("overloaded");

                console.error(
                    `Model ${model} lỗi lần ${attempt}:`,
                    error.message
                );

                if (!temporaryError) {
                    throw error;
                }

                if (attempt < attempts) {
                    await sleep(1500);
                }
            }
        }

        if (i < MODELS.length - 1) {
            console.log(`Chuyển sang model: ${MODELS[i + 1]}`);
        }
    }

    throw lastError;
}

// KIỂM TRA SERVER
app.get("/api/health", (req, res) => {
    res.json({
        status: "success",
        message: "Máy chủ đang hoạt động!"
    });
});

// GIẢI BÀI TẬP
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

QUY TẮC GIẢI BÀI:
- Đọc kỹ đề bài và ảnh nếu có.
- Giải từng bước ngắn gọn.
- Ghi đáp án cuối cùng.
- Không dùng LaTeX.
- Trình bày phép tính dễ nhìn.
- Không tự bịa dữ liệu nếu ảnh không rõ.
- Nếu thiếu dữ kiện, hãy hỏi lại.

QUY TẮC VẼ HÌNH TOÁN HỌC:
- Tự xác định bài có cần hình minh họa hay không.
- Với hình học, hãy vẽ hình phù hợp: tam giác, đường tròn,
  góc, đường cao, đường trung tuyến, đoạn thẳng...
- Với bài đồ thị, hãy vẽ hệ trục tọa độ và đồ thị phù hợp.
- Ghi rõ tên điểm, tên cạnh, góc và các ký hiệu cần thiết.
- Hình phải đúng với dữ kiện đề bài.
- Không vẽ nếu bài không cần hình.

ĐỊNH DẠNG HÌNH:
Nếu cần hình, hãy đặt mã SVG trong một khối code riêng
có nhãn svg, ví dụ:

\`\`\`svg
<svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg">
  <!-- Hình minh họa -->
</svg>
\`\`\`

YÊU CẦU SVG:
- Chỉ sử dụng SVG cơ bản: line, circle, rect, path,
  polygon, polyline, text và g.
- Có viewBox rõ ràng.
- Không dùng JavaScript, không dùng thẻ script.
- Không dùng foreignObject, iframe hoặc nội dung bên ngoài.
- Hình phải có kích thước và nhãn dễ đọc.
- Không đặt mã SVG bên ngoài khối code svg.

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
            message: "AI đang bận hoặc quá tải. Bạn thử lại sau nhé!"
        });
    }
});

// CHAT TỰ NHIÊN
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

// KHỞI ĐỘNG
app.listen(PORT, () => {
    console.log(
        `GIAI-BAI-AI đang chạy tại http://localhost:${PORT}`
    );
});