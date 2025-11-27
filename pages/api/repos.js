// pages/api/repos.js
import axios from "axios";

export default async function handler(req, res) {
  const search = req.query.search || "";
  const page = parseInt(req.query.page, 10) || 1;
  const token = process.env.GITHUB_PAT;

  try {
    const response = await axios.get(
      "https://api.github.com/users/kavia-common/repos",
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "kavia-dashboard",
          Accept: "application/vnd.github+json",
        },
        params: {
          per_page: 100, // Fetch up to 100 repositories per page
          page,
        },
      }
    );

    let repos = response.data;

    if (search) {
      repos = repos.filter(repo =>
        repo.name.toLowerCase().includes(search.toLowerCase())
      );
    }

    const hasNextPage = repos.length === 100;

    res.status(200).json({ repos, hasNextPage });
  } catch (err) {
    console.error("GitHub API error:", err.response?.status, err.response?.data);
    res.status(500).json({ error: "GitHub API Error" });
  }
}
