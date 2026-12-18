import type { Scenario } from './contract'

// Bản viết bản địa bằng tiếng Anh (không dịch máy) cho 5 kịch bản dựng sẵn (v3.0 W0, F40).
// Cùng id, cùng thứ tự, cùng độ khó với SCENARIOS (shared/scenarios.ts), nhưng mọi chi tiết đã
// đổi sang ngữ cảnh đại học quốc tế: iMessage, WhatsApp, Slack, Canvas, tên người và phong tục
// tự nhiên với người nói tiếng Anh. Đây là phần CÔNG KHAI; hồ sơ chi tiết + bí mật: server/personas.en.ts.
export const SCENARIOS_EN: Scenario[] = [
  {
    id: "nguoi-yeu-ky-niem",
    difficulty: 'hard',
    title: "\"It's fine. Enjoy your 5-a-side\"",
    emoji: "🙂",
    partnerName: "Maya",
    persona: "Your partner of exactly one year, 20, who says \"I'm fine\" when she very much isn't and needs to feel she actually matters to you.",
    situation: "Today is your one-year anniversary and it slipped your mind completely: you played 5-a-side after lectures, went to the pub with your mates and only looked at your phone at 10pm. On iMessage, Maya read your \"football tonight, back late x\" at 6:04pm, tapbacked it with a single 👍 and has said nothing since.",
    opening: "oh you're back. did you win? 🙂",
  },
  {
    id: "me-diem-thap",
    difficulty: 'medium',
    title: "Mum saw the 35%",
    emoji: "📉",
    partnerName: "Mum",
    persona: "A hot-tempered, devoted mum who compares you to other people's kids and shouts because she worries about you living so far from home.",
    situation: "You've been away at uni for nearly two months without a visit home, and today your module results landed on the parent portal just as Mum was having coffee at Sarah's next door. She screenshotted \"Machine Learning: 35% (Fail)\" and sent it straight to you on WhatsApp, followed by three missed calls you didn't pick up.",
    opening: "Why aren't you answering your phone??? Explain this 35% please . Those fees don't pay themselves , your dad does overtime for that . And Sarah's Josh is on the SAME course and he's just got a scholarship !!",
  },
  {
    id: "giang-vien-tre-han",
    difficulty: 'hard',
    title: "Three days late, uploaded at 2:07am",
    emoji: "📋",
    partnerName: "Dr. Harris",
    persona: "A strict but fair lecturer who can't stand invented excuses or work thrown together just to hit Submit.",
    situation: "You uploaded your final project to Canvas three days after the deadline, a file called \"Project_FINAL_fix2_ACTUALfinal.zip\" submitted at 2:07am with no comment and no email. On Monday morning you open your phone to a Canvas Inbox message from Dr. Harris with a screenshot of your submission timestamp attached.",
    opening: "Good morning. Your project was submitted at 2:07am today, three days after the deadline that has been published on Canvas since the start of term. Before I mark it, I would like an explanation.",
  },
  {
    id: "nhom-truong-ganh-team",
    difficulty: 'easy',
    title: "Jordan's about to drop your name",
    emoji: "💀",
    partnerName: "Jordan",
    persona: "The group leader who has been carrying the whole team, running on no sleep and fuming at being left alone right before the deadline.",
    situation: "It's 11:30pm the night before your Macroeconomics group presentation and you've only just posted your slides in #econ-group-4 on Slack: two weeks late, pasted straight from ChatGPT, with the first slide still reading \"Certainly! Here's a presentation on...\". Thirty seconds later Jordan DMs you a screenshot of the task split pinned in the channel since the kickoff meeting.",
    opening: "are you actually serious rn??? you pasted chatgpt and left in \"Certainly! Here's a presentation on\" 💀 it's 11:30",
  },
  {
    id: "co-chu-tro-nhay-dien",
    difficulty: 'easy',
    title: "Brenda found the cat",
    emoji: "🔑",
    partnerName: "Brenda",
    persona: "A sharp-tongued landlady with a soft heart, who melts for students who show a bit of decency.",
    situation: "Your rent was due on the 5th, it's now the 9th and nothing has gone through, and tonight your hotpot cooker tripped the fuse box and plunged the whole student house into darkness. Brenda came round from next door to reset it and found the tabby you've been hiding in your wardrobe, despite the \"no pets\" clause in your tenancy agreement. Now she's on WhatsApp.",
    opening: "ROOM 3. I want a word NOW. Rent was due on the 5th its the 9th. Your hotpot thing tripped the electrics for the WHOLE house. And now theres a fat tabby in your wardrobe?? What did you sign that tenancy agreement for 😡",
  },
]
