// The questions a customer sends to a cloud provider, as a Word file: what CCC-2:2024 asks of the provider at the customer's data level.
import { docx, writer } from './docx.js';
import { binding } from './core.js';

const L = {
  ar: { title: 'أسئلة الأمن السيبراني لمقدم الخدمة السحابية', facts: ['المشترك', 'مقدم الخدمة', 'الخدمة السحابية', 'تصنيف البيانات', 'تاريخ الإجابة'], blank: '',
    lead: (n) => `يطلب هذا النموذج من مقدم الخدمة أن يؤكد تطبيق ${n} من متطلبات ضوابط الأمن السيبراني للحوسبة السحابية CCC-2:2024، وهي المتطلبات الملزمة له عند هذا المستوى من البيانات.`,
    how: 'يكتب مقدم الخدمة أمام كل متطلب نعم أو جزئيا أو لا، ثم يذكر الدليل أو موعد استكمال النقص.',
    cols: ['الرقم', 'المتطلب', 'الإجابة', 'الدليل أو الملاحظة'], ans: { done: 'نعم', partial: 'جزئيا', missing: 'لا', na: 'لا ينطبق' },
    sign: 'المجيب عن مقدم الخدمة', scols: ['الاسم', 'الصفة', 'التوقيع', 'التاريخ'],
    from: 'صياغة المتطلبات مختصرة، والنص المعتمد هو الوثيقة العربية للهيئة الوطنية للأمن السيبراني.', foot: 'نموذج مبني على CCC-2:2024 وليس وثيقة صادرة عن الهيئة' },
  en: { title: 'Cybersecurity questions for the cloud provider', facts: ['Customer', 'Provider', 'Cloud service', 'Data classification', 'Answered on'], blank: '',
    lead: (n) => `This form asks the provider to confirm ${n} requirements of the Cloud Cybersecurity Controls CCC-2:2024. They are the ones that bind the provider at this level of data.`,
    how: 'The provider answers yes, partly or no to each requirement, then names the evidence or the date the gap will close.',
    cols: ['Number', 'Requirement', 'Answer', 'Evidence or note'], ans: { done: 'Yes', partial: 'Partly', missing: 'No', na: 'Does not apply' },
    sign: 'Answered for the provider by', scols: ['Name', 'Position', 'Signature', 'Date'],
    from: 'The requirements are in short wording. The text that counts is the Arabic document of the National Cybersecurity Authority.', foot: 'A form based on CCC-2:2024. It is not a document of the Authority' },
};

export const askName = (lang) => `CCC-provider-questions-${lang}.docx`;

export function ask(data, a, lang, levelName) {
  const w = L[lang]; const rtl = lang === 'ar'; const { p, table } = writer(rtl);
  const list = binding(data, 'P', a.entity.level);
  const h = (t) => p(t, { style: 'Heading1' });
  let body = p(w.title, { style: 'Title' })
    + table(w.facts.map((f, i) => [f, [a.entity.name, a.entity.provider, '', levelName, ''][i] || '']), [2700, 6800], false)
    + p(w.lead(list.length)) + p(w.how) + p(w.from, { style: 'Note' });
  for (const sub of data.subdomains) {
    const us = list.filter((u) => u.sub === sub);
    if (us.length) body += h(`${sub.id}  ${sub[lang]}`) + table([w.cols, ...us.map((u) => [u.id, u[lang], w.ans[(a.asks[u.id] || {}).status] || '', (a.asks[u.id] || {}).note || ''])], [1450, 4550, 1100, 2400]);
  }
  body += h(w.sign) + table([w.scols, ['', '', '', '']], [2900, 2700, 2300, 1600]);
  return docx(body, { rtl, title: w.title, footer: w.foot });
}
