"use client";

import React from "react";
import Link from "next/link";

interface UserCellProps {
  name: string;
  email?: string | null;
  image?: string | null;
  href?: string;
  size?: number;
}

const DEFAULT_AVATAR = "/img/avatar/avatar.webp";

export function UserCell({ name, email, image, href, size = 40 }: UserCellProps) {
  const safeSrc =
    image && !/^\/?img\/avatar\/(male|female)\.webp$/i.test(String(image))
      ? String(image)
      : DEFAULT_AVATAR;

  return (
    <div className="d-flex gap-3 align-items-center">
      <img
        src={safeSrc}
        onError={(e) => {
          e.currentTarget.src = DEFAULT_AVATAR;
        }}
        alt={name || "User"}
        width={size}
        height={size}
        className="rounded-pill object-fit-cover flex-shrink-0 border"
        style={{ width: size, height: size }}
      />
      <div className="text-start min-w-0">
        {href ? (
          <Link href={href} prefetch={false} className="fw-semibold text-body text-decoration-none d-block text-truncate">
            {name || "--"}
          </Link>
        ) : (
          <h6 className="m-0 fw-semibold small text-truncate">{name || "--"}</h6>
        )}
        <span className="text-muted small d-block text-truncate">{email || "--"}</span>
      </div>
    </div>
  );
}
