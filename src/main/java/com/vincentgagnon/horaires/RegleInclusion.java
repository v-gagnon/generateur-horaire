package com.vincentgagnon.horaires;

import java.util.ArrayList;
import java.util.List;

public class RegleInclusion {
    private int nombre;
    private List<String> cours = new ArrayList<>();

    public RegleInclusion() {}

    public RegleInclusion(int nombre, List<String> cours) {
        this.nombre = nombre;
        setCours(cours);
    }

    public int getNombre() {
        return nombre;
    }

    public void setNombre(int nombre) {
        this.nombre = nombre;
    }

    public List<String> getCours() {
        return cours;
    }

    public void setCours(List<String> cours) {
        this.cours = (cours != null) ? cours : new ArrayList<>();
    }
}