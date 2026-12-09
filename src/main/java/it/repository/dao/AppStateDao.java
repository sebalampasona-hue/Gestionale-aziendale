package it.repository.dao;

import org.springframework.data.jpa.repository.JpaRepository;

import it.repository.model.AppState;

public interface AppStateDao extends JpaRepository<AppState, Integer> {
}
