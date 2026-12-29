import { render, screen } from "@testing-library/react";

import ConstructLayout, {
  metadata as construct,
} from "@/app/(game)/construct/layout";
import { metadata as register } from "@/app/(auth)/register/layout";

describe("title layouts", () => {
  it("set a title and render only the page", () => {
    expect(construct.title).toBe("Construction");
    expect(register.title).toBe("Create account");
    const { container } = render(
      <ConstructLayout>
        <p>page</p>
      </ConstructLayout>,
    );
    expect(screen.getByText("page").parentElement).toBe(container);
  });
});
