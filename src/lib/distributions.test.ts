import { expect, test } from "vitest";
import { pOfChi2, pOfF, pOfR, pOfT, pOfZ } from "./distributions";

// Compared with printed tables of critical values, where each of these gives p = 0.05 or 0.01.
test.each([
  [pOfT(2.228139, 10), 0.05], [pOfT(3.169273, 10), 0.01], [pOfT(12.7062, 1), 0.05], [pOfT(1.962339, 1000), 0.05],
  [pOfF(4.964603, 1, 10), 0.05], [pOfF(3.098391, 3, 20), 0.05], [pOfF(4.938193, 3, 20), 0.01],
  [pOfChi2(3.841459, 1), 0.05], [pOfChi2(18.307038, 10), 0.05], [pOfChi2(23.209251, 10), 0.01], [pOfChi2(124.342113, 100), 0.05],
  [pOfZ(1.959964), 0.05], [pOfZ(2.575829), 0.01], [pOfR(0.575983, 10), 0.05], [pOfT(0, 5), 1],
])("%f is %f", (got, want) => expect(got).toBeCloseTo(want, 5));
