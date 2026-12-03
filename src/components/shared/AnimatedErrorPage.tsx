"use client";

import Link from "next/link";

interface AnimatedErrorPageProps {
  code: 401 | 403 | 404 | 419 | 500;
  title: string;
  fallbackImage: string;
}

export default function AnimatedErrorPage({
  code,
  title,
  fallbackImage,
}: AnimatedErrorPageProps) {
  return (
    <>
      <link rel="stylesheet" href="/backend/css/style.css" precedence="admin" />
      <section className="four-not-four-section">
        <div className="four-not-four-wrapper">
          <div className="four-not-four-thumb">
            <img
              src={`/error-images/${fallbackImage}`}
              alt={title}
              style={{ maxWidth: "460px", width: "100%", margin: "0 auto", display: "block" }}
            />
          </div>
          <div className="four-not-four-content text-center">
            <h1
              className="title"
              style={{
                fontFamily: 'var(--font-josefin), "Josefin Sans", sans-serif',
                fontWeight: 700,
                color: "#ffffff",
                marginTop: "20px",
              }}
            >
              {code} - {title}
            </h1>
            <div className="four-not-four-btn mt-4">
              <Link
                href="/"
                style={{
                  fontFamily: 'var(--font-josefin), "Josefin Sans", sans-serif',
                  fontWeight: 600,
                }}
              >
                Back To Home
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
