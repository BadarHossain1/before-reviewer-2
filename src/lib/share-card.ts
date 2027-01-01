/** The words to post. It takes only a number, so nothing from a paper can get in. */
export const shareText = (found: number) =>
  (found === 0 ? "Last Look found no slips. Your move, Reviewer 2." : `Last Look found ${found} ${found === 1 ? "slip" : "slips"} before Reviewer 2 did.`);

const WIDTH = 1200, HEIGHT = 630;

/** A picture to post, drawn on this device. Like the text, it knows only the number. */
export async function drawShareCard(found: number): Promise<Blob> {
  const style = getComputedStyle(document.documentElement);
  const colour = (name: string) => style.getPropertyValue(`--color-${name}`).trim();
  const family = (name: string) => style.getPropertyValue(`--font-${name}`).trim();
  const [serif, sans] = [family("serif"), family("sans")];
  await Promise.all([document.fonts.load(`600 80px ${serif}`), document.fonts.load(`500 30px ${sans}`)]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext("2d")!;
  c.fillStyle = colour("desk");
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.fillStyle = colour("sheet");
  c.fillRect(70, 56, WIDTH - 140, HEIGHT - 56);
  c.strokeStyle = colour("rule");
  c.lineWidth = 2;
  c.strokeRect(70, 56, WIDTH - 140, HEIGHT);

  // Line numbers, like on a paper that is sent to reviewers.
  c.fillStyle = colour("faint");
  c.font = `400 22px ${sans}`;
  c.textAlign = "right";
  for (let i = 0; i < 8; i++) c.fillText(String(i + 1), 132, 142 + i * 62);

  c.textAlign = "left";
  c.fillStyle = colour("ink");
  const big = found === 0 ? "No slips." : String(found);
  c.font = `600 ${found === 0 ? 150 : 230}px ${serif}`;
  c.fillText(big, 230, 300);
  const wide = c.measureText(big).width;
  if (found > 0) {
    circle(c, 230 + wide / 2, 222, wide / 2 + 62, 138, colour("red"));
    c.font = `600 66px ${serif}`;
    c.fillText(found === 1 ? "slip found before" : "slips found before", 230 + wide + 100, 212);
    c.fillText("Reviewer 2 did.", 230 + wide + 100, 296);
  } else {
    c.font = `600 70px ${serif}`;
    c.fillText("Your move, Reviewer 2.", 230, 410);
  }
  c.fillStyle = colour("quiet");
  c.font = `500 30px ${sans}`;
  c.fillText("Last Look checks your paper on your own device. Free.", 230, 500);
  c.fillStyle = colour("ink");
  c.font = `600 30px ${sans}`;
  c.fillText(location.host, 230, 552);

  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("no picture"))), "image/png"));
}

/** A loop by hand, as with a red pencil: a bit more than one turn, and not quite round. */
function circle(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, colour: string) {
  c.strokeStyle = colour;
  c.lineWidth = 7;
  c.lineCap = "round";
  c.beginPath();
  for (let i = 0; i <= 80; i++) {
    const a = -2.2 + (i / 80) * Math.PI * 2.16;
    const grow = 1 + (i / 80) * 0.07;
    const [px, py] = [x + Math.cos(a) * rx * grow, y + Math.sin(a) * ry * grow];
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.stroke();
}
