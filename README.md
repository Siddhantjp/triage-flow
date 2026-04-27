# TriageFlow – Real-Time Emergency Resource Allocation

## Setup

```bash
pip install -r requirements.txt
python -m backend.train        # generates zones.geojson + model.pkl
uvicorn backend.main:app --reload
```

API docs: http://localhost:8000/docs
