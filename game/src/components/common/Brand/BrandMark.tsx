import Image from "next/image";

import logo from "../../../../public/logo.png";

interface BrandMarkProps {
  /** Rendered width and height in px (the blog uses 36 in its 64px header). */
  size?: number;
}

/**
 * The round Earth Doom logo, the same art as the blog's header and footer
 * (`blog/src/assets/logo.png`). Decorative: the wordmark next to it is the label.
 */
const BrandMark = ({ size = 36 }: BrandMarkProps) => (
  <Image
    src={logo}
    alt=""
    width={size}
    height={size}
    priority
    className="shrink-0"
    style={{ width: size, height: size }}
  />
);

export default BrandMark;
