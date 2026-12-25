"""Download one Overture Maps layer for all areas of world/areas.json into a parquet file.
usage: fetch_overture.py theme=base/type=water out.parquet"""
import os, sys
from concurrent.futures import ThreadPoolExecutor
from box import BOX
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq

RELEASE = "overturemaps-us-west-2/release/2026-12-16.0/"
W, S, E, N = BOX
layer, out = sys.argv[1:3]
opts = {k: v for k, v in dict(proxy_options=os.environ.get("HTTPS_PROXY"), tls_ca_file_path=os.environ.get("SSL_CERT_FILE")).items() if v}
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **opts)
files = [f.path for f in s3.get_file_info(fs.FileSelector(RELEASE + layer)) if f.size]

def groups(path):
    m = pq.ParquetFile(path, filesystem=s3).metadata
    col = {m.schema.column(i).path: i for i in range(m.num_columns)}
    hit = []
    for g in range(m.num_row_groups):
        st = lambda n: m.row_group(g).column(col["bbox." + n]).statistics
        if st("xmin").min <= E and st("xmax").max >= W and st("ymin").min <= N and st("ymax").max >= S:
            hit.append(g)
    return path, hit

def rows(job):
    t = pq.ParquetFile(job[0], filesystem=s3).read_row_groups(job[1])
    b = t["bbox"].combine_chunks()
    f = lambda n: pc.struct_field(b, n)
    return t.filter(pc.and_(pc.and_(pc.less(f("xmin"), E), pc.greater(f("xmax"), W)), pc.and_(pc.less(f("ymin"), N), pc.greater(f("ymax"), S))))

with ThreadPoolExecutor(16) as ex:
    parts = list(ex.map(rows, [h for h in ex.map(groups, files) if h[1]]))
t = pa.concat_tables(parts)
pq.write_table(t, out)
print(layer, t.num_rows)
