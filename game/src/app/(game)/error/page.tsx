"use client";

import Link from "next/link";

import { Layout } from "@/components/common/Layout";
import { Alert, PageHeader } from "@/components/ui";

/**
 * Renders the error page with a heading.
 *
 * @return {JSX.Element} The Next.js page component.
 */
const Error = () => {
  return (
    <Layout>
      <PageHeader title="Error page" />
      <Alert
        tone="hostile"
        title="Something went wrong"
        action={
          <Link
            href="/"
            className="text-sm font-semibold text-accent hover:text-accent-strong"
          >
            Back to Overview
          </Link>
        }
      >
        The page couldn&apos;t be loaded. Try again in a moment.
      </Alert>
    </Layout>
  );
};

export default Error;
