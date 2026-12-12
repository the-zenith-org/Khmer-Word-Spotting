import argparse

from ultralytics import YOLO

from utils import DEFAULT_DATA, make_data_yaml

p = argparse.ArgumentParser()
p.add_argument("--weights", required=True)
p.add_argument("--data-dir", default=DEFAULT_DATA)
p.add_argument("--split", default="test", choices=["val", "test"])
p.add_argument("--imgsz", type=int, default=640)
p.add_argument("--device", default="0")
a = p.parse_args()

m = YOLO(a.weights).val(data=make_data_yaml(a.data_dir), split=a.split, imgsz=a.imgsz, device=a.device, iou=0.5)
p_val, r_val = float(m.box.mp), float(m.box.mr)
f1_val = (2 * p_val * r_val / (p_val + r_val)) if (p_val + r_val) > 0 else 0.0
print(f"P={p_val:.3f} R={r_val:.3f} F1={f1_val:.3f} mAP50={m.box.map50:.3f}")
