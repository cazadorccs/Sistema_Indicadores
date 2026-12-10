import crypto from 'node:crypto';

export interface MerkleTree {
  root: string;
  leavesData: string[];
  totalLeaves: number;
}

export interface MerkleProofStep {
  position: 'left' | 'right';
  hash: string;
}

/**
 * Implementación de Merkle Tree Hash (MTH) conforme a RFC 6962.
 *
 * MTH({}) = SHA-256("")
 * MTH({d0}) = SHA-256(0x00 || d0)
 * MTH(D[n]) = SHA-256(0x01 || MTH(D[0:k]) || MTH(D[k:n]))
 *
 * donde k es la mayor potencia de 2 menor que n.
 */
export class MerkleService {
  static hashLeaf(data: string | Buffer): Buffer {
    const bufferData = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    return crypto
      .createHash('sha256')
      .update(Buffer.concat([Buffer.from([0x00]), bufferData]))
      .digest();
  }

  static hashChildren(left: Buffer, right: Buffer): Buffer {
    return crypto
      .createHash('sha256')
      .update(Buffer.concat([Buffer.from([0x01]), left, right]))
      .digest();
  }

  private static largestPowerOfTwoLessThan(n: number): number {
    return 1 << Math.floor(Math.log2(n - 1));
  }

  private static mth(leaves: Buffer[]): Buffer {
    if (leaves.length === 0) {
      return crypto.createHash('sha256').update('').digest();
    }
    if (leaves.length === 1) {
      return leaves[0];
    }

    const k = this.largestPowerOfTwoLessThan(leaves.length);
    const left = this.mth(leaves.slice(0, k));
    const right = this.mth(leaves.slice(k));
    return this.hashChildren(left, right);
  }

  static buildTree(leavesData: string[]): MerkleTree {
    const leaves = leavesData.map(data => this.hashLeaf(data));
    return {
      root: this.mth(leaves).toString('hex').toUpperCase(),
      leavesData,
      totalLeaves: leavesData.length
    };
  }

  private static auditPath(leaves: Buffer[], index: number): MerkleProofStep[] {
    if (leaves.length <= 1) return [];

    const k = this.largestPowerOfTwoLessThan(leaves.length);
    if (index < k) {
      const path = this.auditPath(leaves.slice(0, k), index);
      path.push({
        position: 'right',
        hash: this.mth(leaves.slice(k)).toString('hex').toUpperCase()
      });
      return path;
    }

    const path = this.auditPath(leaves.slice(k), index - k);
    path.push({
      position: 'left',
      hash: this.mth(leaves.slice(0, k)).toString('hex').toUpperCase()
    });
    return path;
  }

  static getProof(tree: MerkleTree, leafIndex: number): MerkleProofStep[] {
    if (leafIndex < 0 || leafIndex >= tree.totalLeaves) {
      throw new Error('Índice de hoja fuera del árbol Merkle.');
    }

    const leaves = tree.leavesData.map(data => this.hashLeaf(data));
    return this.auditPath(leaves, leafIndex);
  }

  static verifyProof(
    leafData: string,
    proof: MerkleProofStep[],
    expectedRoot: string
  ): boolean {
    let currentHash = this.hashLeaf(leafData);

    for (const step of proof) {
      const sibling = Buffer.from(step.hash, 'hex');
      currentHash = step.position === 'left'
        ? this.hashChildren(sibling, currentHash)
        : this.hashChildren(currentHash, sibling);
    }

    return currentHash.toString('hex').toUpperCase() === expectedRoot.toUpperCase();
  }
}
