package com.workbench.infra.user;

import com.workbench.domain.user.User;
import com.workbench.domain.user.UserRepository;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;

@Entity
@Table(name = "users")
class UserEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String username;
    public String passwordHash;
    public String role;
    public String displayName;
    public Instant createdAt;

    protected UserEntity() { /* JPA 需要 */ }

    static UserEntity fromDomain(User u) {
        UserEntity e = new UserEntity();
        if (u.id() != null) e.id = u.id();
        e.username = u.username();
        e.passwordHash = u.passwordHash();
        e.role = u.role();
        e.displayName = u.displayName();
        e.createdAt = u.createdAt() == null ? Instant.now() : u.createdAt();
        return e;
    }

    User toDomain() {
        return new User(id, username, passwordHash, role, displayName, createdAt);
    }
}

@Repository
interface UserJpaRepository extends JpaRepository<UserEntity, Long> {

    Optional<UserEntity> findByUsername(String username);
}

@Component
class UserRepositoryAdapter implements UserRepository {

    private final UserJpaRepository jpa;

    UserRepositoryAdapter(UserJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<User> findById(Long id) {
        return jpa.findById(id).map(UserEntity::toDomain);
    }

    @Override
    public Optional<User> findByUsername(String username) {
        return jpa.findByUsername(username).map(UserEntity::toDomain);
    }

    @Override
    public long count() {
        return jpa.count();
    }

    @Override
    public User save(User user) {
        return jpa.save(UserEntity.fromDomain(user)).toDomain();
    }
}
