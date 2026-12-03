"use client";

import { Show, SignInButton, useClerk } from "@clerk/nextjs";

import { Layout } from "@/components/common/Layout";
import { Button } from "@/components/ui";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";

/**
 * Renders a logout button that either signs out the user or redirects them to the sign in page depending on their authentication status.
 *
 * @return {JSX.Element} The JSX element containing the logout button
 */
const Logout = () => {
  const { signOut } = useClerk();
  return (
    <>
      <Layout>
        <PageHeader title="Log out" />
        <Panel>
          <Show when="signed-in">
            <p className="mb-4 text-sm text-muted">
              Your empire keeps running while you are away.
            </p>
            <Button variant="secondary" onClick={() => signOut()}>
              Log out
            </Button>
          </Show>
          <Show when="signed-out">
            <SignInButton>
              <Button>Sign in</Button>
            </SignInButton>
          </Show>
        </Panel>
      </Layout>
    </>
  );
};

export default Logout;
