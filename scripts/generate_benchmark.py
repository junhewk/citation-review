#!/usr/bin/env python3
"""generate_benchmark.py

Generate exactly 1000 distinct synthetic benchmark PDFs by reusing
make_practice.build_work_pdf.  Usage:

    python3 generate_benchmark.py OUTPUT_DIR

OUTPUT_DIR must exist and be empty; existing files are never overwritten.
Document i (0000..0999) becomes doc_NNNN.pdf with title
"Synthetic study NNNN", unique PMID 998NNNNN and
DOI 10.0000/benchmark.NNNN, 3 pages (page 2 blank), and the
distinctive phrase "benchmark sample NNNN" on physical page 3.
Output is deterministic: build_work_pdf is itself deterministic and the
document order is fixed.
"""

import os
import sys

from make_practice import build_work_pdf

COUNT = 1000


def main(argv):
    if len(argv) != 2:
        sys.stderr.write("usage: python3 generate_benchmark.py OUTPUT_DIR\n")
        return 2
    out_dir = argv[1]
    if not os.path.isdir(out_dir):
        sys.stderr.write("error: %s is not a directory\n" % out_dir)
        return 2
    entries = os.listdir(out_dir)
    if entries:
        sys.stderr.write("error: %s is not empty (%d entries); refusing to "
                         "overwrite existing files\n" % (out_dir, len(entries)))
        return 1
    for i in range(COUNT):
        key = "%04d" % i
        work = {
            "pmid": "998%05d" % i,
            "doi": "10.0000/benchmark.%s" % key,
            "page": 3,
            "text": "benchmark sample %s" % key,
        }
        path = os.path.join(out_dir, "doc_%s.pdf" % key)
        with open(path, "xb") as fh:
            fh.write(build_work_pdf(key, work))
    print("wrote %d PDFs to %s" % (COUNT, out_dir))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))