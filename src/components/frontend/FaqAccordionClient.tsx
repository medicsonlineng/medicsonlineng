"use client";

import React, { useState } from "react";

export function FaqAccordionClient({
  faqs,
}: {
  faqs: Array<{ id: number; question: string; answer: string }>;
}) {
  const [openId, setOpenId] = useState<number | null>(faqs[0]?.id ?? null);

  return (
    <div className="accordion" id="faq">
      {faqs.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id} className="accordion-item custom-accordion rounded mb-3">
            <h2 className="accordion-header">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className={`accordion-button custom-accordion-button gap-3 p-0 ${isOpen ? "" : "collapsed"}`}
                aria-expanded={isOpen}
              >
                {item.question}
              </button>
            </h2>
            {isOpen && (
              <div className="accordion-collapse collapse show">
                <div className="accordion-body custom-accordion-body p-0 pt-3">
                  <span>{item.answer}</span>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
