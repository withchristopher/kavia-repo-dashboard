// pages/api/repos-all.js
import axios from "axios";

export const config = {
  api: {
    responseLimit: false, // disables the response size limit
  },
};

export default async function handler(req, res) {
  const token = process.env.GITHUB_PAT;
  let allRepos = [];
  let page = 1;
  const per_page = 100; // max GitHub allows
  const MAX_PAGES = 50; // fetch up to 2000 repos max

  try {
    while (page <= MAX_PAGES) {
      const response = await axios.get(`https://api.github.com/users/kavia-common/repos`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "kavia-dashboard",
          Accept: "application/vnd.github+json",
        },
        params: { per_page, page },
      });

      allRepos = allRepos.concat(response.data);

      if (response.data.length < per_page) break; // last page
      page++;
    }

    res.status(200).json({ repos: allRepos });
  } catch (err) {
    console.error(err.response?.status, err.response?.data);
    res.status(500).json({ error: "Failed to fetch all repos" });
  }
}