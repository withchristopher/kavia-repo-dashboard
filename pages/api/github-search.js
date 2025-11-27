import axios from "axios";

export default async function handler(req, res) {
  const { q } = req.query;
  const token = process.env.GITHUB_PAT;
  try {
    const ghRes = await axios.get(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}+in:name+user:kavia-common`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "kavia-dashboard",
          Accept: "application/vnd.github+json",
        },
      }
    );
    res.status(200).json(ghRes.data);
  } catch (err) {
    res.status(500).json({ error: "GitHub search failed" });
  }
}