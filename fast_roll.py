"""Cross-validate velocity-dependent drag using the variation in inferred launch
speed along a flight, separate from the commanded power."""
import numpy as np,json
from pathlib import Path
def estimate(row):
    t,z=np.asarray(row['ticks']).T
    t=t/.09
    if len(t)<5 or t[-1]-t[1]<100:return
    # Change of inferred initial speed per additional sample time. First
    # point is the most sensitive to small centre offsets.
    slope=np.polyfit(t[1:],z[1:],1,w=t[1:])[0]
    speed=row['speed']
    u=speed*np.exp(-np.mean(t)/(2*(1010+310*speed)))
    return u,slope*2*(1010+310*u)**2/speed
def fit(rows,degree):
    x,y=np.array([estimate(r) for r in rows]).T
    # Constrain the extra term to zero at rest.
    w=x**degree
    return float(np.median(y/w)) if degree else 0
def error(rows,degree,c):
    return [abs(y-c*x**degree) for x,y in map(estimate,rows)]
if __name__=='__main__':
    prior=json.loads(Path('power-study.json').read_text())['rows']
    fresh=json.loads(Path('fresh-power.json').read_text())['rows']
    train=[r for r in prior if estimate(r)]
    valid=[r for r in fresh if estimate(r)]
    models=[]
    for degree in [0,1,2]:
        c=fit(train,degree)
        held=[error([r],degree,fit([x for x in train if r!=x],degree))[0] for r in train]
        test=error(valid,degree,c)
        models.append(dict(degree=degree,coefficient=c,held=float(np.mean(held)),test=float(np.mean(test)) if test else None))
    selected=min(models,key=lambda m:m['held'])
    accepted=bool(valid and selected['test']<models[0]['test'])
    print(len(train),len(valid),models,accepted)
    Path('fast-roll.json').write_text(json.dumps(dict(train=[x['id'] for x in train],valid=[x['id'] for x in valid],models=models,selected=selected,accepted=accepted),indent=2))

