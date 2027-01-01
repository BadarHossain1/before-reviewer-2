// The chance of a result at least this large, for the usual tests. Standard series and continued fractions.

function logGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  return -t + Math.log((2.5066282746310005 * c.reduce((sum, k, i) => sum + k / (x + 1 + i), 1.000000000190015)) / x);
}

function betaFraction(a: number, b: number, x: number): number {
  const tiny = 1e-300;
  const keep = (v: number) => (Math.abs(v) < tiny ? tiny : v);
  let c = 1, d = 1 / keep(1 - ((a + b) * x) / (a + 1)), h = d;
  for (let m = 1; m <= 1000; m++) {
    for (const k of [(m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)), (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 / keep(1 + k * d);
      c = keep(1 + k / c);
      h *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-12) break;
  }
  return h;
}

/** The regularised incomplete beta function. */
function beta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (front * betaFraction(a, b, x)) / a : 1 - (front * betaFraction(b, a, 1 - x)) / b;
}

/** The upper part of the regularised incomplete gamma function. */
function gammaAbove(a: number, x: number): number {
  if (x <= 0) return 1;
  const front = Math.exp(-x + a * Math.log(x) - logGamma(a));
  if (x < a + 1) {
    let term = 1 / a, sum = term;
    for (let n = 1; n < 2000 && term > sum * 1e-14; n++) sum += term *= x / (a + n);
    return 1 - sum * front;
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 2000; i++) {
    const k = -i * (i - a);
    b += 2;
    d = 1 / (k * d + b);
    c = b + k / c;
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-12) break;
  }
  return front * h;
}

export const pOfF = (f: number, df1: number, df2: number) => beta(df2 / (df2 + df1 * f), df2 / 2, df1 / 2);
/** Two-sided. */
export const pOfT = (t: number, df: number) => beta(df / (df + t * t), df / 2, 0.5);
export const pOfChi2 = (x: number, df: number) => gammaAbove(df / 2, x / 2);
/** Two-sided. */
export const pOfR = (r: number, df: number) => (Math.abs(r) >= 1 ? 0 : pOfT(r * Math.sqrt(df / (1 - r * r)), df));
/** Two-sided. */
export const pOfZ = (z: number) => pOfChi2(z * z, 1);
