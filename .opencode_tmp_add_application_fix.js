const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const file = '/c/Users/arsov/AppData/Roaming/InterviewTrack/applications.json'
const dir = path.dirname(file)
fs.mkdirSync(dir, { recursive: true })

let data = { applications: [], version: 1 }
let hadCorrupt = false

if (fs.existsSync(file)) {
  const raw = fs.readFileSync(file, 'utf8').trim()
  if (raw) {
    try {
      data = JSON.parse(raw)
    } catch {
      hadCorrupt = true
      fs.copyFileSync(file, '/c/Users/arsov/AppData/Roaming/InterviewTrack/applications.json.backup')
      data = { applications: [], version: 1 }
    }
  }
}

if (!Array.isArray(data.applications)) data.applications = []
if (typeof data.version !== 'number') data.version = 1

const listingText = `Seargin logo
Seargin
Share
Show more options
.Net with Angular
Poland - 2 hours ago - 35 applicants
Promoted by hirer - Company review time is typically 1 week

Remote
Full-time
Easy Apply

About the job
As we are a dynamic team of passionate specialists, and we work in international teams all over the world, we will look for the same business acumen. Facing with customers, we are "out of box thinking" professionals. Our top performers have a team player attitude and they cope with challenges on the daily basis. If it all sounds familiar to you - we are looking forward to cooperating with you.

Skills and attributes for success:
- Knack for writing clean, readable code in line with most well-known software design patterns and good practices.
- Eager to learn new technologies and frameworks including Azure Cloud

Key responsibilities:
- Applying object-oriented and functional programming styles to real-world software engineering problems in a full-stack capacity.
- Demonstrate understanding of high-quality coding and testing practices.
- Adopt Agile software delivery techniques and technologies including Continuous Integration & Continuous Delivery (CI/CD).
- Developing solutions using a variety of technologies and tools hosted in Azure.

Requirements 'must have':
- 4+ years of commercial experience with .Net technologies (C#, .NET/.NET Core, Entity Framework or other ORM, WCF)
- 2+ years of experience with some of the following Azure services: Functions, Logic apps, Web Apps, SQL Server and others
- 3+ years of experience in Angular (or React experience with recent Angular experience)
- Knowledge of Architectural and Design patterns
- Experience working with web services / APIs e.g. SOAP / REST
- Knowledge of Clean Code and Unit Testing
- Knowledge of SQL
- Experience with source code management (GIT), Continuous Integration, Continuous Delivery and automated deployment
- Fluent English (spoken and written)

Requirements 'nice to have':
- Azure certificates`

const entry = {
  id: crypto.randomUUID(),
  job_title: '.Net with Angular',
  company: 'Seargin',
  listing_text: listingText,
  listing_url: 'https://www.linkedin.com/jobs/search/?currentJobId=4386300934&distance=25&f_TPR=r86400&f_WT=2&geoId=91000000&keywords=.net%20core&origin=JOB_SEARCH_PAGE_JOB_FILTER&refresh=true',
  compensation: 'Unknown - verify before applying',
  remote_policy: 'Remote',
  location_restrictions: 'Poland listing; no explicit North Macedonia exclusion stated',
  evaluation_score: 8,
  recommendation: 'APPLY',
  evaluation_notes: 'Passes non-negotiables (remote listing, no explicit exclusion of North Macedonia, salary not stated but should be verified early). Strong match for your .NET + Angular + Azure + CI/CD background.',
  status: 'Evaluating',
  notes: 'AI Summary: Strong fit for your profile. The role stack (.NET/.NET Core, Angular, Azure, SQL, REST/SOAP, CI/CD, clean code/testing) closely matches your recent hands-on experience and team-lead delivery background. Remote setup and international collaboration align well. Compensation is not listed, so verify pay range early to ensure it meets your EUR 4,500/month floor.\n\nTips & Tricks: Emphasize concrete outcomes from .NET + Angular projects (architecture decisions, performance improvements, test coverage, deployment automation). Prepare short examples on Azure services, API integrations, and how you improved code quality standards in Agile teams.\n\nImportant Caveats / Watch-outs: Posting is labeled under Poland, so confirm cross-border contracting/payroll eligibility from North Macedonia early. Also confirm salary band, employment type (B2B vs employment), and expected overlap hours/time-zone collaboration.',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
}

const nowMs = Date.now()
const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const targetCompany = norm(entry.company)
const targetTitle = norm(entry.job_title)
const duplicate = data.applications.some((a) => {
  const ts = Date.parse(a.created_at || '')
  if (Number.isNaN(ts) || nowMs - ts > thirtyDaysMs) return false
  if (norm(a.company) !== targetCompany) return false
  const t = norm(a.job_title)
  return t && (t.includes(targetTitle) || targetTitle.includes(t) || t.split(' ').some((w) => w.length > 3 && targetTitle.includes(w)))
})

if (duplicate) {
  entry.notes += '\n\nDuplicate warning: Similar role at the same company was added in the last 30 days; saved anyway for tracking.'
}

data.applications.push(entry)
fs.writeFileSync(file, JSON.stringify(data, null, 2))

console.log(JSON.stringify({
  saved: true,
  hadCorrupt,
  duplicate,
  id: entry.id,
  shortId: entry.id.slice(0, 8),
  file
}, null, 2))
