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
                }, 25000);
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

// KIỂM TRA CÓ YÊU CẦU VẼ HÌNH KHÔNG
function needsDiagram(question) {
    return /vẽ|hình minh họa|minh hoạ|đồ thị|biểu diễn hình|sơ đồ/i.test(question);
}

// LẤY NỘI DUNG TRẢ LỜI
function getText(response) {
    return typeof response.text === "string"
        ? response.text
        : "";
}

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
ĐỀ BÀI:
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

        const solveInstruction = `
Bạn là GIAI-BAI-AI, trợ lý học tập dành cho học sinh lớp 1 đến lớp 12.

NHIỆM VỤ:
- Giải bài chính xác bằng tiếng Việt.
- Trình bày từng bước ngắn gọn, dễ hiểu.
- Ghi đáp án cuối cùng rõ ràng.
- Không tự bịa dữ kiện.
- Nếu ảnh không rõ hoặc thiếu dữ kiện, hãy nói rõ.
- Dùng LaTeX cho công thức toán học, ví dụ: $BC = 5$ cm.
- Không viết công thức trong khối code.

QUY TẮC VẼ HÌNH:
1. Đọc kỹ xem đề bài có yêu cầu vẽ hình hay không.
2. Nếu đề yêu cầu vẽ hình, BẮT BUỘC phải tạo hình minh họa bằng SVG.
3. Không được trả lời rằng bạn không thể vẽ hình.
4. Không được chỉ mô tả cách vẽ bằng lời thay cho hình SVG.
5. Hình phải đúng dữ kiện, có tên điểm, cạnh, góc và ký hiệu cần thiết.
6. Với hình học, vẽ hình rõ ràng, cân đối, dễ nhìn.
7. Với đồ thị, cần có trục tọa độ, điểm và đường biểu diễn phù hợp.
8. Nếu đề không yêu cầu hình và không cần hình thì không cần tạo SVG.

ĐỊNH DẠNG BẮT BUỘC KHI CẦN VẼ:
Đặt mã SVG trong một khối code riêng như sau:

\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 300">
  <line x1="80" y1="220" x2="80" y2="70" stroke="black" stroke-width="2"/>
  <line x1="80" y1="220" x2="280" y2="220" stroke="black" stroke-width="2"/>
  <line x1="80" y1="70" x2="280" y2="220" stroke="black" stroke-width="2"/>
  <text x="65" y="235" font-size="16">A</text>
  <text x="65" y="60" font-size="16">B</text>
  <text x="290" y="230" font-size="16">C</text>
</svg>
\`\`\`

QUY TẮC SVG:
- Phải có thẻ mở <svg> và thẻ đóng </svg>.
- Phải có xmlns và viewBox.
- Chỉ sử dụng các thẻ SVG cơ bản: line, circle, rect, path, polygon, polyline, text, g.
- Không dùng JavaScript, script, iframe hoặc foreignObject.
- Không dùng hình ảnh bên ngoài.
- Ghi nhãn bằng chữ rõ ràng, không để chữ bị chồng lên nhau.
- Không đặt SVG bên ngoài khối code có nhãn svg.
- Không giải thích rằng mình không thể vẽ.

CÁCH TRÌNH BÀY:
- Phần 1: Phân tích đề bài.
- Phần 2: Lời giải từng bước.
- Phần 3: Hình minh họa SVG nếu được yêu cầu.
- Phần 4: Đáp án.
`;

        const response = await callGemini({
            contents: [{
                role: "user",
                parts
            }],
            config: {
                systemInstruction: solveInstruction
            }
        });

        let answer = getText(response);

        // NẾU ĐỀ YÊU CẦU VẼ NHƯNG AI CHƯA TẠO SVG
        if (
            needsDiagram(question) &&
            !/```svg[\s\S]*?<\/svg>\s*```/i.test(answer)
        ) {
            console.log("AI chưa tạo SVG, đang yêu cầu vẽ bổ sung...");

            try {
                const retryResponse = await callGemini({
                    contents: [{
                        role: "user",
                        parts: [{
                            text: `
Đề bài ban đầu:
${question}

Lời giải AI đã tạo:
${answer}

YÊU CẦU:
Hãy tạo hình minh họa SVG đúng với đề bài trên.
Chỉ trả về một khối code có nhãn svg.
Không được nói rằng bạn không thể vẽ.
Đảm bảo SVG có thẻ mở <svg> và thẻ đóng </svg>.
`
                        }]
                    }],
                    config: {
                        systemInstruction: `
Bạn là công cụ tạo hình minh họa toán học.
Nhiệm vụ duy nhất là tạo SVG chính xác theo đề bài.
Bắt buộc trả về mã trong khối \`\`\`svg.
Không giải thích bằng lời.
Không từ chối vẽ hình.
`
                    }
                });

                const extraSvg = getText(retryResponse);

                if (/```svg[\s\S]*?<\/svg>\s*```/i.test(extraSvg)) {
                    answer += "\n\nHình minh họa:\n\n" + extraSvg;
                } else {
                    console.log("AI vẫn chưa tạo được SVG hợp lệ.");
                }

            } catch (retryError) {
                console.error("Lỗi tạo SVG bổ sung:", retryError.message);
            }
        }

        res.json({
            status: "success",
            message: answer || "AI chưa tạo được câu trả lời.",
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
            message: getText(response) || "AI chưa trả lời được."
        });

    } catch (error) {
        console.error("Lỗi Chat AI:", error);

        res.status(500).json({
            status: "error",
            message: "AI đang bận hoặc quá tải. Bạn thử lại nhé!"
        });
    }
});

// KHỞI ĐỘNG SERVER
app.listen(PORT, () => {
    console.log(
        `GIAI-BAI-AI đang chạy tại http://localhost:${PORT}`
    );
});