import { ChartJSNodeCanvas } from "chartjs-node-canvas";
import puppeteer from "puppeteer";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "128mb",
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { repos, COLORS, searchWord } = req.body;

  try {
    // -----------------------------------------
    // AGGREGATE REPO METRICS
    // -----------------------------------------
    const totalStars = repos.reduce((s, r) => s + r.stargazers_count, 0);
    const totalForks = repos.reduce((s, r) => s + r.forks_count, 0);
    const totalIssues = repos.reduce((s, r) => s + r.open_issues_count, 0);
    const totalWatchers = repos.reduce((s, r) => s + r.watchers_count, 0);

    const languageCount = {};
    const categoryCount = {};
    const wordCounts = {};

    const categorizeRepo = (name) => {
      if (/note/i.test(name)) return "Note-taking";
      if (/recipe/i.test(name)) return "Recipe";
      if (/chat/i.test(name)) return "Chat";
      return "Other";
    };

    repos.forEach((r) => {
      if (r.language) {
        languageCount[r.language] = (languageCount[r.language] || 0) + 1;
      }

      const cat = categorizeRepo(r.name);
      categoryCount[cat] = (categoryCount[cat] || 0) + 1;

      r.name.split(/[-_ ]/).forEach((w) => {
        w = w.toLowerCase();
        if (
          w.length > 2 &&
          !["the", "and", "for", "with", "app"].includes(w)
        ) {
          wordCounts[w] = (wordCounts[w] || 0) + 1;
        }
      });
    });

    const sortedWords = Object.entries(wordCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 100);

    // -----------------------------------------
    // CHART GENERATION
    // -----------------------------------------
    const width = 300;
    const height = 200;

    const chartJSNodeCanvas = new ChartJSNodeCanvas({ width, height });

    const languageChart = await chartJSNodeCanvas.renderToDataURL({
      type: "pie",
      data: {
        labels: Object.keys(languageCount),
        datasets: [
          {
            data: Object.values(languageCount),
            backgroundColor: COLORS,
          },
        ],
      },
      options: {
        plugins: {
          legend: { position: "bottom" },
        },
      },
    });

    const categoryChart = await chartJSNodeCanvas.renderToDataURL({
      type: "pie",
      data: {
        labels: Object.keys(categoryCount),
        datasets: [
          {
            data: Object.values(categoryCount),
            backgroundColor: COLORS,
          },
        ],
      },
      options: {
        plugins: {
          legend: { position: "bottom" },
        },
      },
    });

    // -----------------------------------------
    // HTML FOR PDF
    // -----------------------------------------
    const html = `
<html>
<head>
<meta charset="UTF-8">
<title>Kavia Dashboard PDF</title>

<style>
  body {
    font-family: sans-serif;
    padding: 48px 24px; /* More top padding */
    max-width: 1100px;
    margin: auto;
  }

  h1, h2, h3 { margin: 4px 0; }

  /* --- CHART LAYOUT --- */
  .charts-two-col {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    gap: 40px;
    width: 100%;
    margin-top: 20px;
  }

  .chart-box {
    display: flex;
    flex-direction: row;
    gap: 20px;
    align-items: flex-start;
    width: 50%;
    min-width: 450px;
  }

  .chart-img img {
    border: 1px solid #ddd;
    border-radius: 6px;
    padding: 6px;
    background: #fafafa;
    width: 300px;
    height: auto;
  }

  .count-list {
    flex: 1;
    font-size: 13px;
    min-width: 120px;
  }

  .count-list ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .count-list li {
    margin-bottom: 3px;
  }

  /* --- PAGE BREAK --- */
  .page-break {
    page-break-before: always;
    margin-top: 60px; /* Padding on new page */
  }

  /* --- TAG CLOUD --- */
  .tag-cloud {
    margin-top: 28px;
    text-align: center;
  }

  .tag-cloud ul {
    list-style: none;
    padding: 0;
  }

  .tag-cloud li {
    display: inline-block;
    margin: 0 8px 4px;
    font-size: 13px;
  }

  /* PDF-safe responsive behavior */
  @media(max-width: 1000px){
    .charts-two-col {
      flex-direction: column;
      align-items: center;
    }
    .chart-box {
      width: 100%;
      max-width: 550px;
      justify-content: center;
    }
  }
</style>
</head>

<body>

<h1>Kavia AI – ${repos.length} Repositories${searchWord ? ` (Search: "${searchWord}")` : ""}</h1>

<p>
  <strong>Total Stars:</strong> ${totalStars} |
  <strong>Total Forks:</strong> ${totalForks} |
  <strong>Total Issues:</strong> ${totalIssues} |
  <strong>Total Watchers:</strong> ${totalWatchers}
</p>

<div class="charts-two-col">

  <div class="chart-box">
    <div class="chart-img">
      <h3>Languages</h3>
      <img src="${languageChart}" />
    </div>
    <div class="count-list">
      <h4>List</h4>
      <ul>
        ${Object.entries(languageCount)
          .map(([k, v]) => `<li>${k}: ${v}</li>`)
          .join("")}
      </ul>
    </div>
  </div>

  <div class="chart-box">
    <div class="chart-img">
      <h3>Categories</h3>
      <img src="${categoryChart}" />
    </div>
    <div class="count-list">
      <h4>List</h4>
      <ul>
        ${Object.entries(categoryCount)
          .map(([k, v]) => `<li>${k}: ${v}</li>`)
          .join("")}
      </ul>
    </div>
  </div>

</div>

<!-- PAGE BREAK BELOW CHARTS -->
<div class="page-break"></div>

<div class="tag-cloud">
  <h3>Most Common Words (Top 100)</h3>
  <ul>
    ${sortedWords
      .map(([w, c]) => `<li>${w} (${c})</li>`)
      .join("")}
  </ul>
</div>

</body>
</html>
`;

    // -----------------------------------------
    // PDF GENERATION
    // -----------------------------------------
    const browser = await puppeteer.launch({
      args: ["--no-sandbox"],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });

    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: {
        top: "20px",
        bottom: "20px",
        left: "20px",
        right: "20px",
      },
    });

    await browser.close();

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=\"kavia-dashboard.pdf\""
    );
    res.send(pdf);

  } catch (err) {
    console.error("PDF ERROR:", err);
    res.status(500).json({ error: "PDF generation failed" });
  }
}
