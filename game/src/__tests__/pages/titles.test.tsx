import { render, screen } from "@testing-library/react";

import * as addUser from "@/app/(game)/addUser/layout";
import * as construct from "@/app/(game)/construct/layout";
import * as energy from "@/app/(game)/energy/layout";
import * as error from "@/app/(game)/error/layout";
import * as logout from "@/app/(game)/logout/layout";
import * as politics from "@/app/(game)/politics/layout";
import * as production from "@/app/(game)/production/layout";
import * as register from "@/app/(auth)/register/layout";
import * as research from "@/app/(game)/research/layout";
import * as resources from "@/app/(game)/resources/layout";
import * as senate from "@/app/(game)/senate/layout";

describe("title layouts", () => {
  it.each([
    ["addUser", addUser, "Create player"],
    ["construct", construct, "Construction"],
    ["energy", energy, "Energy"],
    ["error", error, "Error"],
    ["logout", logout, "Log out"],
    ["politics", politics, "Politics"],
    ["production", production, "Production"],
    ["register", register, "Create account"],
    ["research", research, "Research"],
    ["resources", resources, "Resources"],
    ["senate", senate, "Senate"],
  ])("%s sets its title and renders only the page", (_route, layout, title) => {
    const { default: Layout, metadata } = layout;
    expect(metadata.title).toBe(title);
    const { container } = render(
      <Layout>
        <p>page</p>
      </Layout>,
    );
    expect(screen.getByText("page").parentElement).toBe(container);
  });
});
