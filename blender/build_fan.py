"""Builds the trackside spectator (fan.glb). Bikes and riders are made in code: src/RiderAndBike.js."""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *


def mats():
    M = {}
    for n, c in dict(paint=(.02, .16, .17), fork=(.9, .18, .01), black=(.018, .018, .02), rubber=(.022, .021, .021), metal=(.5, .5, .52), gold=(.42, .27, .1),
                     cable=(.22, .46, .02), jersey=(.17, .32, .02), accent=(.03, .03, .034), pants=(.012, .013, .016), vest=(.014, .014, .016), glove=(.013, .013, .015),
                     glovepad=(.17, .33, .02), lens=(.95, .2, .015), frame=(.75, .75, .73), skin=(.42, .25, .17), plate=(.02, .14, .5), sole=(.28, .27, .25)).items():
        M[n] = mat(n, c)
    return M


# ------------------------------------------------------------ wheels
def build_fan():
    reset(); M = mats()
    black, skin, jersey, accent, pants = (M[k] for k in ("black", "skin", "jersey", "accent", "pants"))
    q = [tube([(0, 0, .75), (0, 0, 1.15), (0, 0, 1.45)], [.17, .2, .15], jersey, 4, True),
         ball((0, .01, 1.63), (.1, .11, .13), skin), ball((0, -.01, 1.7), (.115, .12, .09), accent)]
    for s in (-1, 1):
        q.append(tube([(s * .08, 0, .8), (s * .1, 0, .05)], [.085, .06], pants, 3))
        q.append(ball((s * .1, .05, .05), (.06, .13, .05), black))
        q.append(tube([(s * .19, 0, 1.38), (s * .36, .06, 1.6), (s * .3, .08, 1.92)], [.06, .05, .04], jersey, 3, True))
        q.append(ball((s * .3, .08, 1.95), (.045, .045, .05), skin))
    join("fan", q)
    export("fan")


if __name__ == "__main__":
    build_fan(); print("FAN DONE")
