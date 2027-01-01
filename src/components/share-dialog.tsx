import { useEffect, useRef, useState } from "react";
import { drawShareCard, shareText } from "@/lib/share-card";

/** Shows the picture before it is shared. It has a number in it, and nothing from the paper. */
export function ShareDialog({ found, onClose }: { found: number; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [card, setCard] = useState<{ file: File; url: string }>();
  const [said, setSaid] = useState("");
  const text = shareText(found);

  useEffect(() => {
    box.current?.showModal();
    title.current?.focus(); // otherwise the browser picks a button and draws a ring around it
    let url = "";
    let gone = false;
    drawShareCard(found).then((blob) => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      setCard({ file: new File([blob], "last-look.png", { type: "image/png" }), url });
    }).catch(() => setSaid("Your browser could not draw the picture. You can still copy the text."));
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [found]);

  const link = typeof location === "undefined" ? "" : location.origin;
  const canShare = card && typeof navigator.canShare === "function" && navigator.canShare({ files: [card.file] });
  const copy = () => navigator.clipboard.writeText(`${text} ${link}`).then(() => setSaid("Text copied."), () => setSaid("Your browser did not allow copying."));

  return (
    <dialog ref={box} className="share" onClose={onClose} aria-labelledby="share-title">
      <h2 id="share-title" ref={title} tabIndex={-1}>{text}</h2>
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn on this device, so there is nothing to optimise */}
      <div className="share-picture">{card && <img src={card.url} width={1200} height={630} alt={`A picture that says: ${text}`} />}</div>
      <p>The picture shows only the number. Nothing from your paper is in it.</p>
      <div className="buttons">
        {canShare && <button type="button" className="button" onClick={() => navigator.share({ files: [card.file], text: `${text} ${link}` }).catch(() => {})}>Share</button>}
        {card && <a className={canShare ? "button quiet" : "button"} href={card.url} download="last-look.png">Save picture</a>}
        <button type="button" className="button quiet" onClick={copy}>Copy text</button>
        <button type="button" className="text-button" onClick={() => box.current?.close()}>Close</button>
      </div>
      <p role="status" className="said">{said}</p>
    </dialog>
  );
}
