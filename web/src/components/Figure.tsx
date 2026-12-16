import * as stylex from "@stylexjs/stylex";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import Illustration, { type IllName } from "./Illustrations";

export default function Figure({ name, className = "" }: { name: IllName; className?: string }) {
  return <Illustration name={name} className={className} />;
}

// Every page opens the same way: the title set big in the direction's display
// face, one line on what the page is for, the page's own figures and actions,
// and the page's illustration kept small at the side. A rule closes it.
export function PageHead({ title, lede, figure, children }: {
  title: string; lede: string; figure: IllName; tint?: string; children?: React.ReactNode;
}) {
  return (
    <header {...stylex.props(head.root)}>
      <HStack gap={6} vAlign="end" hAlign="between" xstyle={head.row}>
        <VStack gap={3} xstyle={head.text}>
          <Heading level={1} xstyle={head.title}>{title}</Heading>
          <Text type="large" weight="normal" color="secondary" xstyle={head.lede}>{lede}</Text>
          {children}
        </VStack>
        <Figure name={figure} className="page-figure-fresh" />
      </HStack>
    </header>
  );
}

const head = stylex.create({
  root: {
    paddingBlock: "var(--spacing-6) var(--spacing-5)",
    marginBlockEnd: "var(--spacing-6)",
    borderBlockEnd: "var(--rule-bar, 2px) solid var(--color-text-primary)",
  },
  row: { flexWrap: { default: "nowrap", "@media (max-width: 40rem)": "wrap-reverse" } },
  text: { minWidth: 0, flexGrow: 1 },
  title: {
    fontFamily: "var(--font-display)",
    fontWeight: "var(--display-weight)",
    letterSpacing: "var(--tracking-display)",
    textTransform: "var(--display-case)" as "none", // a theme token: none or uppercase
    fontSize: "clamp(2.5rem, 6vw, 4.5rem)",
    lineHeight: 0.95,
    overflowWrap: "break-word",
    maxWidth: "none",
  },
  lede: { maxWidth: "48ch" },
});
