# <img src="docs/mark.svg" width="36" height="36" alt="" align="center"> Saudi cloud cybersecurity controls

![Ten seconds of the tool: an invented entity picks its role and data class, assesses its requirements and questions its provider](docs/about/flow-en.gif)

See what CCC-2:2024 asks of a cloud provider and of its customer, assess your side, and send your provider the questions.

**[Open it](https://siteq8.github.io/Saudi-Cloud-Controls/)** | [How it works](https://siteq8.github.io/Saudi-Cloud-Controls/about/en/) | [بالعربية](#بالعربية)

The Cloud Cybersecurity Controls come from the National Cybersecurity Authority (NCA). They bind Saudi government entities, private entities with critical national infrastructure, and the cloud providers that serve them. This toolkit has them in Arabic and English.

## What each side has to meet

The classification of the data decides it.

| | Provider | Customer |
| --- | --- | --- |
| Mandatory for confidential, secret and top secret data | 106 | 29 |
| Mandatory for public data | 82 | 21 |
| Recommended for public data | 23 | 7 |
| Does not apply to public data | 1 | 1 |

A requirement here is a subcontrol, or a main control that has none. For the provider that is 94 subcontrols and 12 main controls, and for the customer 26 and 3. Both sides also have to meet the Essential Cybersecurity Controls (ECC).

## What it does

1. **Shows both sides in one picture.** 24 topics, the provider on one side and the customer on the other.
2. **Assesses your side.** Mark each requirement as met, partly met, not met or not applicable, with an owner and where the evidence is. Each has its page in the NCA document and the ECC control it extends.
3. **Questions your provider.** A Word form with what binds the provider at your class of data. Record the answers and see where it falls short. A provider can download the same form with its own results filled in.
4. **Works out the dates.** Vulnerability scans and penetration tests have set intervals. The tool counts them for a year and writes a calendar file.
5. **Reports.** Print the report, download the register for Excel, or save the assessment as a file.

The score counts a met requirement as 1 and a partly met one as half. What you have not assessed counts as not met, and what does not apply is left out.

Everything stays in the browser. There is no account and no tracking.

## Command line

Needs Node 18 or later and installs nothing else.

```
npx github:SiteQ8/Saudi-Cloud-Controls scope --role customer --data confidential
```

| Command | What it does |
| --- | --- |
| `scope --role customer --data public` | How many requirements bind you |
| `list --role provider` | The requirements |
| `show 2-2` | One topic, both sides, with suggested evidence |
| `init assessment.json --role customer --data confidential --name "..."` | A new assessment file |
| `report assessment.json` | The result and the provider's gaps |
| `ask assessment.json` | The Word questions for your provider |
| `dates assessment.json --start 2027-01-03 --out dates.ics` | The calendar file |
| `serve` | The tool on your own computer |

Add `--ar` for Arabic. The page and the command line read the same file.

## MCP server

Read-only, and it answers from the bundled data without opening a connection.

```json
{
  "mcpServers": {
    "ccc": { "command": "npx", "args": ["-y", "github:SiteQ8/Saudi-Cloud-Controls", "mcp"] }
  }
}
```

| Tool | What it returns |
| --- | --- |
| `ccc_scope` | How many requirements bind a role at a class of data |
| `ccc_topics` | The 24 topics with the count on each side |
| `ccc_topic` | One topic in full |
| `ccc_search` | Requirements that match words in Arabic or English |
| `ccc_report` | Score, provider gaps and dates of a saved assessment |

## Sources

| Source | Used for |
| --- | --- |
| [CCC-2:2024](https://nca.gov.sa/ar/regulatory-documents/controls-list/ccc/), NCA, Arabic and English | Numbers, titles, pages and what is mandatory at each level |
| [Schedule of violations and penalties](https://nca.gov.sa/ar/news/cybersecurity-violations/), NCA, October 2026 | The fines |

The wording of the requirements is our summary and the evidence is our suggestion. The NCA's Arabic text is the reference. Where the English text differs from it, the tool follows the Arabic and lists the differences on its Sources page. See [NOTICE.md](NOTICE.md).

## Change it

The data is in `data/controls.json` and the page text in `data/ui.json`. After a change:

```
npm run build
npm test
```

## In my textbook

These controls are part of the chapter on laws and standards in [Cybersecurity in the Gulf](https://cyberingulf.3li.info/).

---

<div dir="rtl">

## بالعربية

![عشر ثوان من الأداة، تختار جهة مفترضة دورها وتصنيف بياناتها ثم تقيم متطلباتها وتسأل مقدم خدمتها](docs/about/flow.gif)

اعرف ما تطلبه CCC-2:2024 من مقدم الخدمة السحابية ومن المشترك، ثم قيم ما عليك وأرسل الأسئلة إلى مقدم خدمتك.

**[افتح الأداة](https://siteq8.github.io/Saudi-Cloud-Controls/)** | [شرح الأداة](https://siteq8.github.io/Saudi-Cloud-Controls/about/)

أصدرت الهيئة الوطنية للأمن السيبراني ضوابط الحوسبة السحابية للجهات الحكومية السعودية وللجهات الخاصة ذات البنية التحتية الوطنية الحساسة ولمن يقدم لها الخدمات السحابية، وهي هنا بالعربية والإنجليزية.

### ما يلزم كل طرف

يحدده تصنيف البيانات.

| | مقدم الخدمة | المشترك |
| --- | --- | --- |
| ملزم في البيانات المقيدة والسرية والسرية للغاية | 106 | 29 |
| ملزم في البيانات العامة | 82 | 21 |
| موصى به في البيانات العامة | 23 | 7 |
| لا ينطبق على البيانات العامة | 1 | 1 |

المتطلب هنا هو كل ضابط فرعي، ومعه كل ضابط رئيسي ليس تحته ضوابط فرعية، وهي عند مقدم الخدمة 94 ضابطا فرعيا و12 رئيسيا، وعند المشترك 26 و3، والضوابط الأساسية ECC لازمة معها للطرفين.

### ما تفعله الأداة

1. **تعرض الطرفين في صورة واحدة** فيها 24 موضوعا، مقدم الخدمة في جهة والمشترك في الجهة الأخرى.
2. **تقيم ما عليك** وتسجل المسؤول ومكان الدليل، ومع كل متطلب صفحته في وثيقة الهيئة والضابط الذي يكمله من ECC.
3. **تسأل مقدم خدمتك** بنموذج Word فيه ما يلزمه عند تصنيف بياناتك، وتسجل إجاباته فيظهر النقص عنده، ويستطيع مقدم الخدمة أن ينزل النموذج نفسه وفيه نتائجه.
4. **تحسب المواعيد** لفحص الثغرات واختبار الاختراق لمدة سنة وتضعها في ملف تقويم.
5. **تخرج التقرير** للطباعة والسجل لبرنامج Excel وملف التقييم لتكمله لاحقا.

يحسب المطبق كاملا والمطبق جزئيا نصفا، وما لم تقيمه يحسب غير مطبق، أما ما لا ينطبق فلا يدخل في الحساب.

يبقى كل شيء في متصفحك، فلا حساب ولا تتبع.

### سطر الأوامر وخادم MCP

أضف `--ar` إلى أي أمر من الأوامر أعلاه لتقرأ النتيجة بالعربية، وتجد إعداد خادم MCP وأدواته في القسم الإنجليزي.

### المصادر

الأرقام والعناوين والصفحات والإلزام من وثيقة الهيئة، والغرامات من جدول المخالفات والعقوبات الصادر في أكتوبر 2026، أما صياغة المتطلبات والأدلة فمن عملنا، والمرجع هو النص العربي للهيئة.

هذه الضوابط جزء من فصل الأنظمة والمعايير في كتابي [الأمن السيبراني في الخليج العربي](https://cyberingulf.3li.info/).

</div>

---

Made by [Ali AlEnezi](https://3li.info/). MIT licence. Not affiliated with or endorsed by the NCA.
