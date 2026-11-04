"use client";

import { useEffect, useState } from "react";

export default function Popup() {
  const [url, setUrl] = useState<string>("");

  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      setUrl(tab?.url ?? "");
    });
  }, []);

  return (
    <main style={{ width: 300, padding: 16 }}>
      <h1 style={{ fontSize: 16, margin: "0 0 8px" }}>Page Reminder</h1>
      <p style={{ margin: 0, wordBreak: "break-all", color: "#555" }}>
        {url || "No active tab"}
      </p>
    </main>
  );
}
