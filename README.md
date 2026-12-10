# 💔 Dỗ Dành Simulator

> 10 lượt nhắn để được tha thứ. Game chat với nhân vật AI đang giận (người yêu, mẹ, giảng viên), có **Quân sư AI** gợi ý câu dỗ.
> Lấy cảm hứng từ 哄哄模拟器 (Trung Quốc, 2024: 700.000 người chơi trong 24 giờ).

Đồ án nhóm môn COMP1682 (AI), làm bằng vibe coding với Claude Code theo Waterfall trong 2 giờ.

## Chạy thử
```bash
npm ci
cp .env.example .env        # điền GEMINI_API_KEY (bỏ trống = dùng mock LLM)
npm run dev                 # http://localhost:5173
```

## Test
```bash
npm run check   # lint + typecheck + unit/API test (không cần API key)
npm run e2e     # Playwright, dùng mock LLM
```

## Cách nhóm làm việc
| Thành phần | Ở đâu |
|---|---|
| Yêu cầu | `PRD.md` |
| Luật & quy trình cho AI | `CLAUDE.md` |
| Thiết kế (flow, screen, Stitch) | `docs/`, `.stitch/DESIGN.md` |
| Hợp đồng FE↔BE | `shared/contract.ts`, `docs/api-contract.md` |
| Phân công & lộ trình | `TASKS.md` |
| Skills dự án | `.claude/skills/` |
| MCP | `.mcp.json` (Stitch, Playwright, Context7) |
| CI | `.github/workflows/ci.yml` |

## Thành viên
| Người | Vai trò | Task |
|---|---|---|
| _A_ | Design & Frontend | A1–A4 |
| _B_ | AI, Backend & Test | B1–B4 |
