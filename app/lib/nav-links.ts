// Single source for primary navigation. Labels follow the live-site menu; Projects and Articles map to the existing /programs and /stories routes.
export const primaryNavLinks = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Volunteer", href: "/volunteer" },
  { label: "Projects", href: "/programs" },
  { label: "Articles", href: "/stories" },
  { label: "FAQ", href: "/faq" },
] as const;

export const navCta = { label: "Donate", href: "/donate" } as const;
