import { Fragment } from "react";

/** Text in which a new line in the admin panel is a new line on the page. */
export function Lines({ children: text }: { children: string }) {
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i ? (
        <>
          {" "}
          <br />
        </>
      ) : null}
      {line}
    </Fragment>
  ));
}
