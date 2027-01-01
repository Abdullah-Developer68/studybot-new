"use client";

import { isValidElement } from "react";
import { DownloadIcon } from "lucide-react";
import {
  CodeBlockDownloadButton,
  useIsCodeFenceIncomplete,
  type ExtraProps,
} from "streamdown";
import { buttonVariants } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { useScrollbar } from "@/hooks/use-scrollbar";

// Code in assistant replies. Streamdown draws a fenced block as <pre><code>,
// so we take the text and language from the inner <code>.
export function AnswerCodeBlock({
  children,
}: React.ComponentProps<"pre"> & ExtraProps) {
  const isIncomplete = useIsCodeFenceIncomplete();
  const [attachScroll, scrollbar] = useScrollbar<HTMLPreElement>();

  const inner = isValidElement<React.ComponentProps<"code">>(children)
    ? children.props
    : null;
  const code = typeof inner?.children === "string" ? inner.children : "";
  const language = /language-(\S+)/.exec(inner?.className ?? "")?.[1] ?? "";
  const lines = useHighlightedCode(code, language);

  return (
    <CodeBlock>
      <CodeBlockHeader>
        <CodeBlockTitle>{language || "text"}</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockDownloadButton
            code={code}
            language={language}
            disabled={isIncomplete}
            className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
          >
            <DownloadIcon />
          </CodeBlockDownloadButton>
          <CodeBlockCopyButton value={code} disabled={isIncomplete} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent
        ref={attachScroll}
        lineNumbers
        className="scrollbar-none max-h-[400px]"
      >
        {lines.map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
      {scrollbar}
    </CodeBlock>
  );
}
