import { useEffect, useState } from "react";
import axios from "axios";
import { PieChart, Pie, Cell, Tooltip, Legend } from "recharts";

const COLORS = [
  "#0088FE", "#00C49F", "#FFBB28", "#FF8042",
  "#A28DFF", "#FF6F91", "#FFB6C1", "#B0E0E6",
  "#FFD700", "#7FFFD4", "#FF69B4", "#20B2AA",
  "#FF6347", "#4682B4", "#32CD32", "#8A2BE2"
];

function categorizeRepo(name) {
  if (/note/i.test(name)) return "Note-taking";
  if (/recipe/i.test(name)) return "Recipe";
  if (/chat/i.test(name)) return "Chat";
  return "Other";
}

function WordList({ repos }) {
  const wordCounts = {};
  repos.forEach(repo => {
    repo.name.split(/[-_ ]/).forEach(word => {
      word = word.toLowerCase();
      if (word.length > 2 && !["the", "and", "for", "with", "app"].includes(word)) {
        wordCounts[word] = (wordCounts[word] || 0) + 1;
      }
    });
  });
  const sortedWords = Object.entries(wordCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 100);

  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, textAlign: "center" }}>
      {sortedWords.map(([word, count]) => (
        <li key={word} style={{ display: "inline-block", margin: "0 8px 4px 0", fontSize: 13 }}>
          {word} ({count})
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  const [repos, setRepos] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pagesToFetch, setPagesToFetch] = useState(1);

  // Debounce search
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (search.trim() === "") {
        fetchRepos("", 1);
        setPage(1);
      } else {
        handleSearch(search);
      }
    }, 500);
    return () => clearTimeout(delayDebounce);
    // eslint-disable-next-line
  }, [search]);

  // Fetch repos with optional search and page
  const fetchRepos = async (searchTerm = "", pageNum = 1) => {
    setLoading(true);
    try {
      const res = await axios.get(`/api/repos`, {
        params: { search: searchTerm, page: pageNum },
      });
      setRepos(res.data.repos);
      setHasNextPage(res.data.hasNextPage);
    } catch {
      alert("Error fetching repositories.");
    }
    setLoading(false);
  };

  // GitHub API search by name
  const handleSearch = async (value) => {
    setLoading(true);
    try {
      const res = await axios.get(
        `/api/github-search?q=${encodeURIComponent(value)}`
      );
      setRepos(res.data.items || []);
      setHasNextPage(false);
    } catch {
      alert("Error searching repositories.");
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!search.trim()) fetchRepos("", page);
    // eslint-disable-next-line
  }, [page]);

  // PDF for N pages (0 = all)
  async function handleDownloadPDFForPages() {
    setPdfLoading(true);
    try {
      let exportRepos = [];
      let searchWord = search.trim();

      if (searchWord) {
        // If searching, export only the current search results
        exportRepos = repos;
      } else {
        // If not searching, fetch N pages or all
        let allRepos = [];
        let currentPage = 1;
        const per_page = 100;
        let keepFetching = true;
        while (keepFetching) {
          const res = await axios.get('/api/repos', { params: { page: currentPage, per_page } });
          allRepos = allRepos.concat(res.data.repos);
          currentPage++;
          if (
            res.data.repos.length < per_page ||
            (pagesToFetch > 0 && currentPage > pagesToFetch)
          ) {
            keepFetching = false;
          }
        }
        exportRepos = allRepos;
      }

      const pdfRes = await axios.post(
        '/api/generate-pdf',
        { repos: exportRepos, COLORS, searchWord },
        { responseType: 'blob' }
      );
      const blob = new Blob([pdfRes.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        searchWord
          ? `kavia-dashboard-search-${searchWord}.pdf`
          : pagesToFetch === 0
          ? 'kavia-dashboard-all-repos.pdf'
          : `kavia-dashboard-${pagesToFetch}-pages.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert("Failed to generate PDF.");
    }
    setPdfLoading(false);
  }

  // Aggregated stats for current page
  const totalStars = repos.reduce((sum, r) => sum + r.stargazers_count, 0);
  const totalForks = repos.reduce((sum, r) => sum + r.forks_count, 0);
  const totalIssues = repos.reduce((sum, r) => sum + r.open_issues_count, 0);
  const totalWatchers = repos.reduce((sum, r) => sum + r.watchers_count, 0);

  const licenseCount = {};
  repos.forEach(r => {
    const license = r.license?.name || "None";
    licenseCount[license] = (licenseCount[license] || 0) + 1;
  });
  const mostCommonLicense = Object.entries(licenseCount).sort((a, b) => b[1] - a[1])[0]?.[0] || "None";

  const mostStarredRepo = repos.reduce((max, r) => r.stargazers_count > (max?.stargazers_count || 0) ? r : max, null);
  const mostForkedRepo = repos.reduce((max, r) => r.forks_count > (max?.forks_count || 0) ? r : max, null);

  const languageCount = {};
  repos.forEach((repo) => {
    if (repo.language) languageCount[repo.language] = (languageCount[repo.language] || 0) + 1;
  });
  const languageData = Object.entries(languageCount).map(([lang, count]) => ({ name: lang, value: count }));

  const categoryCount = {};
  repos.forEach((repo) => {
    const cat = categorizeRepo(repo.name);
    categoryCount[cat] = (categoryCount[cat] || 0) + 1;
  });
  const categoryData = Object.entries(categoryCount).map(([cat, count]) => ({ name: cat, value: count }));

  return (
    <div className="dashboard-container">
      <h1 className="dashboard-title">Kavia Common Repositories Dashboard</h1>
      <div className="pdf-btns">
        <input
          type="number"
          min="0"
          value={pagesToFetch}
          onChange={e => setPagesToFetch(Number(e.target.value))}
          style={{ width: 60, marginRight: 8 }}
          title="Number of pages (0 = all)"
        />
        <button
          onClick={handleDownloadPDFForPages}
          className="pdf-btn"
          disabled={pdfLoading}
        >
          {pdfLoading ? (
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="spinner" />
              Generating PDF...
            </span>
          ) : (
            search.trim()
              ? "Download PDF (Search Results)"
              : pagesToFetch === 0
              ? "Download PDF (All Repos)"
              : `Download PDF (${pagesToFetch} Page${pagesToFetch > 1 ? "s" : ""})`
          )}
        </button>
      </div>
      <input
        type="text"
        placeholder="Search repositories by name..."
        value={search}
        onChange={e => setSearch(e.target.value)}
        className="search-input"
      />

      {loading ? (
        <p>Loading...</p>
      ) : (
        <>
          <h2 className="overview-title">Overview</h2>
          <div className="overview">
            <strong>Total Stars:</strong> {totalStars} &nbsp;|&nbsp;
            <strong>Total Forks:</strong> {totalForks} &nbsp;|&nbsp;
            <strong>Total Open Issues:</strong> {totalIssues} &nbsp;|&nbsp;
            <strong>Total Watchers:</strong> {totalWatchers} &nbsp;|&nbsp;
            <strong>Most Common License:</strong> {mostCommonLicense}
          </div>
          {mostStarredRepo && (
            <div className="repo-highlight">
              <strong>Most Starred Repo:</strong>{" "}
              <a href={mostStarredRepo.html_url} target="_blank" rel="noopener noreferrer">
                {mostStarredRepo.name}
              </a> ({mostStarredRepo.stargazers_count} stars)
            </div>
          )}
          {mostForkedRepo && (
            <div className="repo-highlight">
              <strong>Most Forked Repo:</strong>{" "}
              <a href={mostForkedRepo.html_url} target="_blank" rel="noopener noreferrer">
                {mostForkedRepo.name}
              </a> ({mostForkedRepo.forks_count} forks)
            </div>
          )}

          <div className="charts-grid">
            <div className="chart-cell">
              <h3>Languages</h3>
              <PieChart width={280} height={200}>
                <Pie
                  data={languageData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  fill="#8884d8"
                  label
                >
                  {languageData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </div>
            <div className="chart-cell">
              <h3>Categories</h3>
              <PieChart width={280} height={200}>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  fill="#82ca9d"
                  label
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-cat-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </div>
            <div className="tag-cloud-container">
              <h3>Most Common Words in Repo Names</h3>
              <WordList repos={repos} />
            </div>
          </div>

          {/* Preview Table */}
          <h2 className="table-title" style={{ marginTop: 28, fontSize: 17 }}>
            {search.trim() ? "Search Results" : "Latest Repositories"}
          </h2>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Language</th>
                  <th>Category</th>
                  <th>License</th>
                  <th>Last Updated</th>
                  <th>Created</th>
                  <th>Size (KB)</th>
                  <th>Visibility</th>
                  <th>GitHub</th>
                </tr>
              </thead>
              <tbody>
                {repos.map((repo) => (
                  <tr key={repo.id}>
                    <td>{repo.name}</td>
                    <td>{repo.language}</td>
                    <td>{categorizeRepo(repo.name)}</td>
                    <td>{repo.license?.name || "None"}</td>
                    <td>{new Date(repo.updated_at).toLocaleDateString()}</td>
                    <td>{new Date(repo.created_at).toLocaleDateString()}</td>
                    <td>{repo.size}</td>
                    <td>{repo.private ? "Private" : "Public"}</td>
                    <td>
                      <a href={repo.html_url} target="_blank" rel="noopener noreferrer">
                        View
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

          </div>
        </>
      )}
      <style jsx>{`
       .table-responsive {
                width: 100%;
                overflow-x: auto;
                margin-bottom: 24px;
              }
              table {
                border-collapse: collapse;
                background: #fff;
                font-size: 13px;
                min-width: 600px;
                width: 100%;
              }
              th, td {
                white-space: nowrap;
                text-align: left;
                padding: 6px 10px;
                border-bottom: 1px solid #eee;
              }
              th {
                background: #f7f7f7;
                font-weight: 600;
              }
              tr:hover {
                background: #f0f8ff;
              }
              @media (max-width: 700px) {
                table {
                  font-size: 12px;
                  min-width: 500px;
                }
                th, td {
                  padding: 5px 6px;
                }
              }
            }
        .dashboard-container {
          max-width: 1200px;
          margin: 0 auto;
          padding: 16px;
        }
        .dashboard-title {
          font-size: 24px;
          margin-bottom: 12px;
        }
        .pdf-btns {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
        }
        .pdf-btn {
          padding: 6px 18px;
          font-size: 14px;
          background: #0088FE;
          color: #fff;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          transition: background 0.2s;
        }
        .pdf-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .spinner {
          width: 16px;
          height: 16px;
          border: 2px solid #fff;
          border-top: 2px solid #0088FE;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
          display: inline-block;
        }
        @keyframes spin {
          0% { transform: rotate(0deg);}
          100% { transform: rotate(360deg);}
        }
        .search-input {
          margin-bottom: 16px;
          padding: 6px;
          width: 220px;
          font-size: 13px;
          border: 1px solid #ccc;
          border-radius: 4px;
        }
        .overview-title {
          font-size: 18px;
          margin-bottom: 10px;
        }
        .overview {
          margin-bottom: 14px;
          font-size: 13px;
        }
        .repo-highlight {
          font-size: 13px;
        }
        .charts-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 16px;
          margin-bottom: 24px;
        }
        @media (max-width: 900px) {
          .charts-grid {
            grid-template-columns: 1fr;
          }
        }
        .tag-cloud-container {
          grid-column: span 3;
          text-align: center;
          margin-top: 6px;
        }
      `}</style>
    </div>
  );
}