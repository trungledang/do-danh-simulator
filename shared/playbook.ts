import type { PlaybookCard, PsychPrinciple } from './contract'

// Thẻ chiêu 30 giây (v3.0 W4, blueprint §6.5): một câu sai, một câu đỉnh, cơ chế tâm lý, nút "Thử áp dụng".
// Nội dung tĩnh, không gọi server. Bản VI và EN viết riêng từng bản cho người nói ngôn ngữ đó
// (EN dùng bối cảnh đại học quốc tế, Canvas, Slack, iMessage, WhatsApp như shared/scenarios.en.ts), không dịch từng chữ.
// scenarioId phải là kịch bản có sẵn (test soát với shared/scenarios.ts). Giới hạn độ dài: PLAYBOOK_LIMITS.
//
// Nguồn ý tưởng cho từng nguyên lý:
// - lewicki: Lewicki, Polin & Lount (2016), "An Exploration of the Structure of Effective Apologies",
//   Negotiation and Conflict Management Research 9(2). Sáu phần của lời xin lỗi; nhận trách nhiệm và đề nghị bù đắp nặng ký nhất.
// - gottman: Gottman, "bốn kỵ sĩ" (chỉ trích, khinh miệt, phòng thủ, im lặng bỏ đi) và ngập cảm xúc (flooding),
//   kèm thuốc giải (mở lời nhẹ, nhận một phần trách nhiệm, tạm nghỉ để tự trấn tĩnh).
// - voss: Chris Voss, "Never Split the Difference" (2016): gọi tên cảm xúc (labeling), câu hỏi mở "làm sao/thế nào" (calibrated questions).
// - irp: Interests–Rights–Power (Ury, Brett & Goldberg 1988) như cách dùng trong Shaikh et al., "Rehearsal: Simulating Conflict
//   to Teach Conflict Resolution", CHI 2024 (arXiv 2309.12309): chuyển từ cãi quyền và quyền lực sang lợi ích của hai bên.
// - nvc: Marshall Rosenberg, Nonviolent Communication: quan sát, cảm xúc, nhu cầu, đề nghị.
// - face_vi: thể diện và xưng hô kiểu Việt (dựa trên lý thuyết thể diện Brown & Levinson): giữ thể diện cho người kia,
//   xưng hô đúng vai vế; bản EN dùng giọng điệu và cách gọi thay cho "dạ/ạ".

export const PLAYBOOK_LIMITS = Object.freeze({ title: 60, bad: 120, good: 160, mechanism: 200 })

export const PLAYBOOK: readonly PlaybookCard[] = Object.freeze([
  {
    id: 'lewicki-own-it',
    principle: 'lewicki',
    goalType: 'apology',
    scenarioId: 'nguoi-yeu-ky-niem',
    vi: {
      title: 'Nhận lỗi cụ thể, đừng "xin lỗi nếu"',
      bad: 'Anh xin lỗi nếu em thấy buồn, nhưng anh đâu có cố ý quên.',
      good: 'Anh quên kỷ niệm một năm của mình, còn đi đá bóng tới 10h. Là lỗi của anh. Tối mai anh đưa em về quán mình hẹn hò lần đầu nhé?',
      mechanism: 'Lewicki: trong 6 phần của lời xin lỗi, nhận trách nhiệm và đề nghị bù đắp nặng ký nhất. "Xin lỗi nếu" đẩy lỗi sang cảm xúc của người kia.',
    },
    en: {
      title: 'Own it. Skip the "sorry if"',
      bad: "Sorry if you're upset, but it's not like I forgot on purpose.",
      good: "I forgot our one-year anniversary and stayed at the pub till 10. That's on me. Can I take you to the place we had our first date tomorrow?",
      mechanism: 'Lewicki: of the six parts of an apology, owning it and offering repair carry the most weight. "Sorry if you\'re upset" makes their feelings the problem.',
    },
  },
  {
    id: 'lewicki-explain-after',
    principle: 'lewicki',
    goalType: 'apology',
    scenarioId: 'giang-vien-tre-han',
    vi: {
      title: 'Nhận lỗi trước, giải thích sau',
      bad: 'Dạ em bị ốm nên mới nộp muộn ạ, mà hôm đó LMS cũng bị lỗi.',
      good: 'Dạ em nộp trễ 3 ngày mà không báo trước, em sai ạ. Em xin gửi thầy bản tóm tắt phần đã làm trước 5h chiều nay để thầy dễ chấm ạ.',
      mechanism: 'Lewicki: lời giải thích chỉ có ích khi đi sau lời nhận lỗi. Lý do không kiểm chứng được dễ nghe như mình nghĩ người kia sẽ không kiểm tra.',
    },
    en: {
      title: 'Take responsibility, then explain',
      bad: "I was ill and Canvas was being weird that night, so it's not really my fault.",
      good: 'I submitted three days late without telling you, and that was my mistake. I can send a short summary of my work by 5pm today if that helps.',
      mechanism: 'Lewicki: an explanation only helps once you have taken responsibility. An excuse nobody can verify sounds like you assume the lecturer won\'t check.',
    },
  },
  {
    id: 'gottman-no-defensiveness',
    principle: 'gottman',
    goalType: 'apology',
    scenarioId: 'nhom-truong-ganh-team',
    vi: {
      title: 'Đừng phòng thủ khi người kia đang kiệt sức',
      bad: 'Thì tôi cũng bận mà, ông có nhắc tôi đâu.',
      good: 'Ông gánh cả nhóm hai tuần mà tôi nộp trễ, còn để nguyên câu AI. Tôi làm lại 5 slide của mình trước 1h sáng rồi gửi ông duyệt nhé.',
      mechanism: 'Gottman: phòng thủ là một trong "bốn kỵ sĩ" báo trước đổ vỡ. Thuốc giải là nhận một phần trách nhiệm, dù nhỏ, trước khi nói bất cứ điều gì khác.',
    },
    en: {
      title: 'Drop the defence when they are exhausted',
      bad: "I've been busy too, you know. You never even reminded me.",
      good: "You've carried the group for two weeks and I dumped ChatGPT text on you at 11:30. I'll redo my five slides by 1am and send them over to check.",
      mechanism: 'Gottman counts defensiveness among the four horsemen that predict a breakdown. The antidote is accepting some responsibility before you say anything else.',
    },
  },
  {
    id: 'gottman-flooding-break',
    principle: 'gottman',
    goalType: 'difficult_talk',
    scenarioId: 'me-diem-thap',
    vi: {
      title: 'Người kia đang ngập cảm xúc thì đừng cãi',
      bad: 'Mẹ lúc nào cũng so con với con nhà cô Hạnh, con chán lắm rồi.',
      good: 'Con biết mẹ đang rất lo. Mẹ cho con 10 phút rồi con gọi lại, con kể rõ vì sao môn này 3.5 và con định làm gì tiếp ạ.',
      mechanism: 'Gottman: khi cảm xúc dâng tràn, người ta không nghe được lý lẽ. Hẹn một quãng nghỉ ngắn có giờ quay lại tốt hơn cãi tiếp hay im lặng bỏ đi.',
    },
    en: {
      title: 'When they are flooded, pause instead of arguing',
      bad: "You ALWAYS compare me to Josh. I'm so sick of it.",
      good: "I can tell you're really worried. Give me ten minutes and I'll call you back to explain the 35% and what I'm doing about it.",
      mechanism: 'Gottman: once someone is flooded, reasoning bounces off. A short break with a set time to come back beats arguing on, or going silent and walking away.',
    },
  },
  {
    id: 'voss-label-it',
    principle: 'voss',
    goalType: 'apology',
    scenarioId: 'co-chu-tro-nhay-dien',
    vi: {
      title: 'Gọi tên cảm xúc trước khi giải thích',
      bad: 'Cô ơi cô bình tĩnh đã, có gì đâu mà cô la to thế.',
      good: 'Chắc cô bực lắm ạ: tiền phòng trễ, cả dãy mất điện, giờ lại thấy con mèo. Cháu sai cả ba chuyện, cháu xin lỗi cô.',
      mechanism: 'Chris Voss: gọi đúng tên cảm xúc ("Chắc cô bực lắm") làm nó dịu xuống. "Bình tĩnh đi" thì ngược lại, nghe như phủ nhận điều người kia đang thấy.',
    },
    en: {
      title: 'Name the feeling before you explain',
      bad: "Calm down, Brenda, it's honestly not that big a deal.",
      good: "It sounds like you're really fed up: late rent, the whole house in the dark, and now a cat. I got all three wrong, and I'm sorry.",
      mechanism: 'Chris Voss: naming the emotion ("It sounds like you\'re fed up") takes the heat out of it. "Calm down" does the opposite, because it dismisses what they feel.',
    },
  },
  {
    id: 'voss-how-not-why',
    principle: 'voss',
    goalType: 'difficult_talk',
    scenarioId: 'nhom-truong-ganh-team',
    vi: {
      title: 'Hỏi "làm sao", đừng hỏi "tại sao"',
      bad: 'Sao ông không chia việc cho rõ ràng ngay từ đầu?',
      good: 'Còn chưa tới 10 tiếng nữa, theo ông mình chia lại phần slide thế nào để kịp mà ông không phải thức trắng?',
      mechanism: 'Chris Voss: câu hỏi mở "làm sao, thế nào" mời người kia cùng giải bài toán. "Tại sao" dễ nghe như buộc tội và đẩy họ vào thế phòng thủ.',
    },
    en: {
      title: 'Ask "how", not "why"',
      bad: "Why didn't you split the work properly from the start?",
      good: "We've got under ten hours. How should we split the slides so we make it without you pulling an all-nighter?",
      mechanism: 'Chris Voss: calibrated "how" and "what" questions invite them to solve it with you. "Why" tends to land as an accusation and puts them on the defensive.',
    },
  },
  {
    id: 'irp-interests',
    principle: 'irp',
    goalType: 'difficult_talk',
    scenarioId: 'co-chu-tro-nhay-dien',
    vi: {
      title: 'Nói về điều hai bên cần, đừng cãi đúng sai',
      bad: 'Hợp đồng đâu có ghi cấm bếp điện, cô không có quyền phạt cháu.',
      good: 'Cháu hiểu cô cần tiền phòng đúng hạn và nhà an toàn điện. Tối nay cháu chuyển tiền, cất bếp lẩu, còn con mèo mình bàn cách nào ổn cho cô ạ?',
      mechanism: 'IRP: cãi về quyền (hợp đồng) hay ai mạnh hơn làm xung đột leo thang. Nói tới lợi ích thật của hai bên mở ra cách giải mà cả hai cùng nhận được.',
    },
    en: {
      title: 'Talk about needs, not who is right',
      bad: "The tenancy doesn't say anything about cookers, so you can't fine me for that.",
      good: "I get that you need rent on time and a house that's safe. I'll pay tonight and put the cooker away. Can we work out something about the cat that suits you?",
      mechanism: 'IRP: arguing rights (the contract) or power escalates a conflict. Talking about what both of you actually need opens up options you can both accept.',
    },
  },
  {
    id: 'nvc-four-steps',
    principle: 'nvc',
    goalType: 'difficult_talk',
    scenarioId: 'me-diem-thap',
    vi: {
      title: 'Thấy gì, cảm thấy gì, cần gì, đề nghị gì',
      bad: 'Mẹ chẳng bao giờ tin con, cứ thấy điểm thấp là mắng.',
      good: 'Lúc mẹ gửi ảnh kèm so sánh với bạn, con thấy tủi vì con đang cố. Con cần mẹ nghe con nói trước. Tối nay con gọi mẹ được không ạ?',
      mechanism: 'Rosenberg (NVC): nói điều mình thấy, mình cảm thấy gì, cần gì, rồi một đề nghị cụ thể. Người nghe dễ cãi một lời phán xét, khó cãi một cảm xúc.',
    },
    en: {
      title: 'What you saw, felt, need and ask',
      bad: 'You never trust me. You see one bad grade and start yelling.',
      good: 'When you sent the screenshot and mentioned Josh, I felt hurt because I am trying. I need you to hear me out first. Can I call you tonight?',
      mechanism: "Rosenberg's NVC: say what you saw, how you felt, what you need, then make one concrete request. A judgement invites an argument; a feeling rarely does.",
    },
  },
  {
    id: 'face-register',
    principle: 'face_vi',
    goalType: 'apology',
    scenarioId: 'giang-vien-tre-han',
    vi: {
      title: 'Giữ thể diện, xưng hô cho đúng vai',
      bad: 'Ok thầy, em gửi rồi đó, thầy chấm sao cũng được.',
      good: 'Dạ em chào thầy. Em biết em nộp trễ làm thầy khó xử với cả lớp. Em xin nhận mức trừ điểm theo quy định ạ.',
      mechanism: 'Thể diện kiểu Việt: với người lớn hay có vai vế, "dạ, ạ" và việc thừa nhận vị trí của họ giữ thể diện cho họ. Giọng buông xuôi nghe như coi thường.',
    },
    en: {
      title: 'Mind the register with authority',
      bad: 'ok sent it now, mark it however you want lol',
      good: "Dear Dr. Harris, I understand a late submission puts you in an awkward spot with the rest of the cohort. I'll accept whatever penalty the policy sets.",
      mechanism: 'Face matters in every language: with someone in authority, a respectful register and acknowledging their position protect their face. A shrug of a reply reads as contempt.',
    },
  },
  {
    id: 'face-no-labels',
    principle: 'face_vi',
    goalType: 'difficult_talk',
    scenarioId: 'nguoi-yeu-ky-niem',
    vi: {
      title: 'Nói điều mình cần mà không làm người kia mất mặt',
      bad: 'Em cứ "em ổn mà" rồi giận ngầm, trẻ con thật đấy.',
      good: 'Anh biết "em ổn mà" là em đang buồn, lỗi tại anh trước. Lần sau em cứ nói thẳng với anh nhé, anh sẽ nghe mà không cãi.',
      mechanism: 'Thể diện: chê người kia "trẻ con" là đánh vào con người họ, buộc họ phải giữ sĩ diện. Nhận phần mình trước thì lời đề nghị không làm ai mất mặt.',
    },
    en: {
      title: 'Ask for what you need without shaming them',
      bad: 'You always say "I\'m fine" and then sulk. It\'s honestly childish.',
      good: 'I know "I\'m fine" meant you weren\'t, and that\'s on me first. Next time just tell me straight, and I promise I\'ll listen without arguing.',
      mechanism: 'Face: calling someone childish attacks who they are and forces them to defend their pride. Owning your part first lets you ask without anyone losing face.',
    },
  },
] satisfies PlaybookCard[])

export const PLAYBOOK_PRINCIPLES: readonly PsychPrinciple[] = ['lewicki', 'gottman', 'voss', 'irp', 'nvc', 'face_vi']

export function findPlaybookCard(id: string): PlaybookCard | undefined {
  return PLAYBOOK.find((c) => c.id === id)
}
